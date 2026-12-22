import * as v from 'valibot';
import { Problem } from './problem.ts';

export const BUDGET_FILE = 'budget.json';

const Id = v.pipe(v.string(), v.minLength(1));
const Name = v.pipe(v.string(), v.trim(), v.minLength(1));
const Archived = v.exactOptional(v.literal(true));

const BudgetSchema = v.object({
	version: v.literal(1),
	income: v.array(v.object({ id: Id, name: Name, archived: Archived })),
	groups: v.array(v.object({ id: Id, name: Name })),
	categories: v.array(
		v.object({
			id: Id,
			name: Name,
			group: Id,
			archived: Archived,
			carryover: v.exactOptional(v.object({ from: v.pipe(v.string(), v.regex(/^\d{4}-(0[1-9]|1[0-2])$/)), opening: v.pipe(v.number(), v.integer()) })),
		}),
	),
});

/** What `budget.json` holds. */
export type Budget = v.InferOutput<typeof BudgetSchema>;

/** @throws {Problem} `bad-file` when the text isn't a budget this version can read. */
export function parseBudget(text: string): Budget {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Problem('bad-file', `${BUDGET_FILE} isn't valid JSON. GitHub's history for the file has the last good version.`);
	}
	const result = v.safeParse(BudgetSchema, data);
	if (result.success) return result.output;
	const [issue] = result.issues;
	throw new Problem('bad-file', `${BUDGET_FILE} has a problem at ${v.getDotPath(issue) ?? 'the top level'}: ${issue.message}`);
}

export function formatBudget(budget: Budget): string {
	return `${JSON.stringify(budget, null, 2)}\n`;
}

function newId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => (byte % 36).toString(36)).join('');
}

const STARTER: Record<string, string[]> = {
	Giving: ['Church', 'Charity'],
	Housing: ['Rent or mortgage', 'Utilities', 'Phone and internet'],
	Food: ['Groceries', 'Eating out'],
	Transportation: ['Gas', 'Insurance', 'Maintenance'],
	Personal: ['Clothing', 'Health', 'Fun money'],
	'Saving up': ['Emergency fund', 'Christmas'],
};

/** A new budget with common categories and no amounts. */
export function starterBudget(): Budget {
	const groups = Object.keys(STARTER).map((name) => ({ id: newId(), name }));
	return {
		version: 1,
		income: [{ id: newId(), name: 'Paychecks' }],
		groups,
		categories: groups.flatMap((group) => (STARTER[group.name] ?? []).map((name) => ({ id: newId(), name, group: group.id }))),
	};
}

export function renameCategory(budget: Budget, id: string, name: string): Budget {
	return { ...budget, categories: budget.categories.map((category) => (category.id === id ? { ...category, name } : category)) };
}
