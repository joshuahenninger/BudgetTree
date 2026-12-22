import { BUDGET_FILE, type Books, changedFiles, openBooks } from './files.ts';
import { type RepoAccess, commitFiles, readHead, readSnapshot } from './github.ts';
import { Problem } from './problem.ts';
import { sampleBooks } from './sample.ts';
import { starterBooks } from './starter.ts';
import { loadSample, saveSample } from './storage.ts';

export interface OpenBudget {
	books: Books;
	/** The commit the budget was read at, or null for the sample, which has no commits. */
	head: string | null;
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

/** Stops a save that would leave files this app can't open again. */
const refuseUnreadable = (books: Books) => void openBooks(changedFiles(null, books));

const HARMLESS_FILES = /^(readme|license|agents|claude)(\.\w+)?$|^\.git(ignore|attributes)$/i;

/**
 * A budget kept in a private repo. Opening a new repo puts a starter budget in it.
 * Opening a repo that holds other files and no budget throws `wrong-repo` and adds nothing.
 */
export function githubHome(access: RepoAccess): BudgetHome {
	return {
		async open(known) {
			const head = await readHead(access);
			if (known && head === known.head) return known;
			// Starting a new budget here would replace the copy this device has.
			if (known && !head) throw new Problem('no-access', `GitHub no longer shows a budget in ${access.repo}. Check that the repo is still there and that your key includes it.`);
			const { paths, json } = head ? await readSnapshot(access, head) : { paths: [], json: {} as Record<string, string> };
			if (json[BUDGET_FILE] !== undefined) return { books: openBooks(json), head };
			if (!paths.every((path) => HARMLESS_FILES.test(path)))
				throw new Problem('wrong-repo', `${access.repo} already holds other files, and none of them is a budget. Make a new private repo just for your budget.`);
			const books = starterBooks();
			return { books, head: await commitFiles(access, head, changedFiles(null, books), 'Start the budget') };
		},
		async save(opened, books, message) {
			refuseUnreadable(books);
			const files = changedFiles(opened.books, books);
			if (!Object.keys(files).length) return { ...opened, books };
			return { books, head: await commitFiles(access, opened.head, files, message) };
		},
	};
}

/** The sample budget. Changes to it stay in this browser. */
export const sampleHome: BudgetHome = {
	async open(known) {
		if (known) return known;
		const files = await loadSample();
		return { books: files ? openBooks(files) : sampleBooks(), head: null };
	},
	async save({ head }, books) {
		refuseUnreadable(books);
		await saveSample(changedFiles(null, books));
		return { books, head };
	},
};
