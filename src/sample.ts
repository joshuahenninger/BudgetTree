import { DEFAULT_CURRENCY } from './currency.ts';
import { type Amount, type Books, type Day, type Month, type Transaction, inCurrency } from './files.ts';
import { text } from './text.ts';
import { addMonths, thisMonth } from './words.ts';

const words = text.sample;

type Entry = [day: number, type: Transaction['type'], amount: Amount, line: string, payee: string, by: string];

const PLANNED: Record<string, Amount> = {
	'paycheck-1': 170000,
	'paycheck-2': 170000,
	tithe: 52000,
	rent: 165000,
	utilities: 23000,
	groceries: 60000,
	'eating-out': 15000,
	christmas: 10000,
	'car-repairs': 15000,
};

const LAST_MONTH: Entry[] = [
	[1, 'received', 170000, 'paycheck-1', words.employer, words.laptop],
	[1, 'spent', 165000, 'rent', words.landlord, words.laptop],
	[2, 'spent', 26000, 'tithe', words.church, words.laptop],
	[4, 'spent', 21840, 'groceries', words.market, words.samsPhone],
	[9, 'spent', 23000, 'utilities', words.power, words.laptop],
	[13, 'spent', 4260, 'eating-out', words.tacos, words.alexsPhone],
	[15, 'received', 170000, 'paycheck-2', words.employer, words.laptop],
	[16, 'spent', 26000, 'tithe', words.church, words.laptop],
	[18, 'spent', 35760, 'groceries', words.market, words.alexsPhone],
	[24, 'spent', 10740, 'eating-out', words.pizza, words.samsPhone],
];

const THIS_MONTH: Entry[] = [
	[1, 'received', 170000, 'paycheck-1', words.employer, words.laptop],
	[1, 'spent', 165000, 'rent', words.landlord, words.laptop],
	[2, 'spent', 26000, 'tithe', words.church, words.laptop],
	[3, 'spent', 26750, 'groceries', words.market, words.samsPhone],
	[5, 'spent', 64000, 'christmas', words.toys, words.alexsPhone],
	[8, 'spent', 11800, 'utilities', words.power, words.laptop],
	[10, 'spent', 18125, 'groceries', words.market, words.alexsPhone],
	[11, 'received', 1275, 'groceries', words.market, words.alexsPhone],
	[12, 'spent', 9400, 'eating-out', words.pizza, words.samsPhone],
	[14, 'spent', 6900, 'eating-out', words.tacos, words.alexsPhone],
	[15, 'received', 170000, 'paycheck-2', words.employer, words.laptop],
	[16, 'spent', 26000, 'tithe', words.church, words.laptop],
];

function transactions(month: Month, entries: Entry[]): Record<string, Transaction> {
	return Object.fromEntries(
		entries.map(([day, type, amount, line, payee, by], index) => {
			const date: Day = `${month}-${String(day).padStart(2, '0')}`;
			return [`${month}-${index + 1}`, { type, date, amount, line, payee, by, edited: `${date}T17:00:00.000Z` }];
		}),
	);
}

/** The made-up budget that a visitor sees before they connect their own: this month and the one before. */
export function sampleBooks(month: Month = thisMonth(), currency = DEFAULT_CURRENCY): Books {
	const before = addMonths(month, -1);
	return {
		budget: inCurrency(
			{
				version: 1,
				income: [
					{ id: 'paycheck-1', name: words.paycheck1 },
					{ id: 'paycheck-2', name: words.paycheck2 },
				],
				groups: [
					{ id: 'giving', name: words.giving },
					{ id: 'housing', name: words.housing },
					{ id: 'food', name: words.food },
					{ id: 'saving', name: words.savingUp },
				],
				categories: [
					{ id: 'tithe', name: words.tithe, group: 'giving' },
					{ id: 'rent', name: words.rent, group: 'housing' },
					{ id: 'utilities', name: words.utilities, group: 'housing' },
					{ id: 'groceries', name: words.groceries, group: 'food' },
					{ id: 'eating-out', name: words.eatingOut, group: 'food' },
					{ id: 'christmas', name: words.christmas, group: 'saving', carryover: { from: before, opening: 80000 } },
					{ id: 'car-repairs', name: words.carRepairs, group: 'saving', carryover: { from: before, opening: 30000 } },
				],
			},
			currency,
		),
		months: {
			[before]: { planned: PLANNED, transactions: transactions(before, LAST_MONTH) },
			[month]: { planned: PLANNED, transactions: transactions(month, THIS_MONTH) },
		},
		bank: [],
		accounts: [],
		orders: [],
		rules: [],
	};
}
