import type { Budget } from './files.ts';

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
