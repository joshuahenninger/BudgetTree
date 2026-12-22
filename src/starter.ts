import { newId } from './edits.ts';
import { type Books, inCurrency } from './files.ts';

const STARTER: Record<string, string[]> = {
	Giving: ['Church', 'Charity'],
	Housing: ['Rent or mortgage', 'Utilities', 'Phone and internet'],
	Food: ['Groceries', 'Eating out'],
	Transportation: ['Gas', 'Insurance', 'Maintenance'],
	Personal: ['Clothing', 'Health', 'Fun money'],
	'Saving up': ['Emergency fund', 'Christmas'],
};

/** A new budget with common categories and no amounts. */
export function starterBooks(currency: string): Books {
	const groups = Object.keys(STARTER).map((name) => ({ id: newId(), name }));
	return {
		budget: inCurrency(
			{
				version: 1,
				income: [{ id: newId(), name: 'Paychecks' }],
				groups,
				categories: groups.flatMap((group) => (STARTER[group.name] ?? []).map((name) => ({ id: newId(), name, group: group.id }))),
			},
			currency,
		),
		months: {},
	};
}
