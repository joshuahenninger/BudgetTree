import { guessCurrency } from './currency.ts';
import { BUDGET_FILE, type Books, changedFiles, describeIssue, readBooks } from './files.ts';
import { GUIDE } from './guide.ts';
import { type RepoAccess, checkPrivate, commitFiles, readHead, readSnapshot } from './github.ts';
import { COUNTRY } from './locale.ts';
import { Problem } from './problem.ts';
import { sampleBooks } from './sample.ts';
import { starterBooks } from './starter.ts';
import { loadSample, saveSample } from './storage.ts';
import { text } from './text.ts';

export interface OpenBudget {
	books: Books;
	/** The commit the budget was read at, or null for the sample, which has no commits. */
	head: string | null;
	/** The guide files for AI agents that its home doesn't have yet. The next save adds them. */
	lacks: string[];
}

/** A place that keeps a budget. */
export interface BudgetHome {
	/**
	 * Opens the newest copy. That is `known` itself when nothing changed since.
	 * @throws {Problem} When the budget can't be read.
	 */
	open(known?: OpenBudget): Promise<OpenBudget>;
	/** @throws {Problem} `changed-elsewhere` when the budget has moved on from `opened`. Nothing is saved. */
	save(opened: OpenBudget, books: Books, message: string): Promise<OpenBudget>;
}

/** @throws {Problem} `bad-file` when a file isn't one this version can read. */
export function openBooks(files: Record<string, string>): Books {
	const result = readBooks(files);
	if ('books' in result) return result.books;
	throw new Problem('bad-file', text.problems.badFile(describeIssue(result.issues[0])));
}

/** Stops a save that would leave files this app can't open again. */
const refuseUnreadable = (books: Books) => void openBooks(changedFiles(null, books));

const guideFiles = (paths: string[]) => Object.fromEntries(paths.flatMap((path) => (GUIDE[path] ? [[path, GUIDE[path]]] : [])));

const HARMLESS_FILES = /^(readme|license|agents|claude)(\.\w+)?$|^\.git(ignore|attributes)$/i;

/**
 * A budget kept in a private repo. Opening a new repo puts a starter budget in it.
 * Opening a repo that holds other files and no budget throws `wrong-repo` and adds nothing.
 * A repo that was made public since it was connected throws `public-repo`, and nothing is read or saved.
 * @param mayStart When false, a new repo throws `wrong-repo` too.
 */
export function githubHome(access: RepoAccess, mayStart = true): BudgetHome {
	return {
		async open(known) {
			await checkPrivate(access);
			const head = await readHead(access);
			if (known && head === known.head) return known;
			// Starting a new budget here would replace the copy this device has.
			if (known && !head) throw new Problem('no-access', text.problems.budgetGone(access.repo));
			const { paths, json } = head ? await readSnapshot(access, head) : { paths: [], json: {} as Record<string, string> };
			const lacks = Object.keys(GUIDE).filter((path) => !paths.includes(path));
			if (json[BUDGET_FILE] !== undefined) return { books: openBooks(json), head, lacks };
			if (!mayStart) throw new Problem('wrong-repo', text.problems.noBudget(access.repo));
			if (!paths.every((path) => HARMLESS_FILES.test(path)))
				throw new Problem('wrong-repo', text.problems.otherFiles(access.repo));
			const books = starterBooks(guessCurrency(COUNTRY));
			const files = { ...changedFiles(null, books), ...guideFiles(lacks) };
			return { books, head: await commitFiles(access, head, files, 'Start the budget'), lacks: [] };
		},
		async save(opened, books, message) {
			refuseUnreadable(books);
			const files = changedFiles(opened.books, books);
			if (!Object.keys(files).length) return { ...opened, books };
			await checkPrivate(access);
			return { books, head: await commitFiles(access, opened.head, { ...files, ...guideFiles(opened.lacks) }, message), lacks: [] };
		},
	};
}

/** The sample budget. Changes to it stay in this browser. */
export const sampleHome: BudgetHome = {
	async open(known) {
		if (known) return known;
		const files = await loadSample();
		return { books: files ? openBooks(files) : sampleBooks(undefined, guessCurrency(COUNTRY)), head: null, lacks: [] };
	},
	async save(opened, books) {
		refuseUnreadable(books);
		await saveSample(changedFiles(null, books));
		return { ...opened, books };
	},
};
