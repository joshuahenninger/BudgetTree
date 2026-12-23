import { newId } from './edits.ts';
import { type Books, inCurrency } from './files.ts';
import { text } from './text.ts';

/** A new budget with common categories and no amounts. */
export function starterBooks(currency: string): Books {
	const groups = text.starter.groups.map(({ name, categories }) => ({ id: newId(), name, categories }));
	return {
		budget: inCurrency(
			{
				version: 1,
				income: text.starter.income.map((name) => ({ id: newId(), name })),
				groups: groups.map(({ id, name }) => ({ id, name })),
				categories: groups.flatMap((group) => group.categories.map((name) => ({ id: newId(), name, group: group.id }))),
			},
			currency,
		),
		months: {},
		bank: [],
		accounts: [],
		orders: [],
		rules: [],
	};
}
