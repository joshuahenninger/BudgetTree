import { starterBudget } from './budget.ts';
import { BUDGET_FILE, type Budget, formatFile, parseBudget } from './files.ts';
import { type RepoAccess, commitFiles, readSnapshot } from './github.ts';
import { Problem } from './problem.ts';
import { sampleBooks } from './sample.ts';
import { loadSample, saveSample } from './storage.ts';

export interface OpenBudget {
	budget: Budget;
	/** The commit the budget was read at, or null for the sample, which has no commits. */
	head: string | null;
}

/** A place that keeps a budget. */
export interface BudgetHome {
	/** @throws {Problem} When the budget can't be read. */
	open(): Promise<OpenBudget>;
	/** @throws {Problem} `changed-elsewhere` when the budget has moved on from `head`. Nothing is saved. */
	save(head: string | null, budget: Budget, message: string): Promise<OpenBudget>;
}

const HARMLESS_FILES = /^(readme|license|agents|claude)(\.\w+)?$|^\.git(ignore|attributes)$/i;

/**
 * A budget kept in a private repo. Opening a new repo puts a starter budget in it.
 * Opening a repo that holds other files and no budget throws `wrong-repo` and adds nothing.
 */
export function githubHome(access: RepoAccess): BudgetHome {
	const save: BudgetHome['save'] = async (head, budget, message) => ({
		budget,
		head: await commitFiles(access, head, { [BUDGET_FILE]: formatFile(budget) }, message),
	});
	return {
		save,
		async open() {
			const { head, paths, json } = await readSnapshot(access);
			const text = json[BUDGET_FILE];
			if (text !== undefined) return { budget: parseBudget(text), head };
			if (!paths.every((path) => HARMLESS_FILES.test(path)))
				throw new Problem('wrong-repo', `${access.repo} already holds other files, and none of them is a budget. Make a new private repo just for your budget.`);
			return save(head, starterBudget(), 'Start the budget');
		},
	};
}

/** The sample budget. Changes to it stay in this browser. */
export const sampleHome: BudgetHome = {
	async open() {
		const text = await loadSample();
		return { budget: text ? parseBudget(text) : sampleBooks().budget, head: null };
	},
	async save(head, budget) {
		await saveSample(formatFile(budget));
		return { budget, head };
	},
};
