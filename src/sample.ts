import type { Budget } from './budget.ts';

/** The made-up budget that a visitor sees before they connect their own. */
export const SAMPLE_BUDGET: Budget = {
	version: 1,
	income: [{ id: 'paychecks', name: 'Paychecks' }],
	groups: [
		{ id: 'giving', name: 'Giving' },
		{ id: 'housing', name: 'Housing' },
		{ id: 'food', name: 'Food' },
		{ id: 'saving', name: 'Saving up' },
	],
	categories: [
		{ id: 'tithe', name: 'Tithe', group: 'giving' },
		{ id: 'rent', name: 'Rent', group: 'housing' },
		{ id: 'utilities', name: 'Utilities', group: 'housing' },
		{ id: 'groceries', name: 'Groceries', group: 'food' },
		{ id: 'eating-out', name: 'Eating out', group: 'food' },
		{ id: 'christmas', name: 'Christmas', group: 'saving' },
		{ id: 'car-repairs', name: 'Car repairs', group: 'saving' },
	],
};
