import { DEFAULT_CURRENCY } from './currency.ts';
import { type Amount, type Books, type Day, type Month, type Transaction, inCurrency } from './files.ts';
import { addMonths, thisMonth } from './words.ts';

type Entry = [day: number, type: Transaction['type'], amount: Amount, line: string, payee: string, by: string];

const PLANNED: Record<string, Amount> = {
	paychecks: 340000,
	tithe: 52000,
	rent: 165000,
	utilities: 23000,
	groceries: 60000,
	'eating-out': 15000,
	christmas: 10000,
	'car-repairs': 15000,
};

const LAST_MONTH: Entry[] = [
	[1, 'received', 170000, 'paychecks', 'Northside Dental', 'Laptop'],
	[1, 'spent', 165000, 'rent', 'Maple Street Apartments', 'Laptop'],
	[2, 'spent', 26000, 'tithe', 'Church', 'Laptop'],
	[4, 'spent', 21840, 'groceries', 'Corner Market', "Sam's phone"],
	[9, 'spent', 11830, 'utilities', 'City Power', 'Laptop'],
	[13, 'spent', 4260, 'eating-out', 'Taco Stand', "Alex's phone"],
	[15, 'received', 170000, 'paychecks', 'Northside Dental', 'Laptop'],
	[16, 'spent', 26000, 'tithe', 'Church', 'Laptop'],
	[18, 'spent', 29715, 'groceries', 'Corner Market', "Alex's phone"],
	[24, 'spent', 7980, 'eating-out', 'Pizza Night', "Sam's phone"],
];

const THIS_MONTH: Entry[] = [
	[1, 'received', 170000, 'paychecks', 'Northside Dental', 'Laptop'],
	[1, 'spent', 165000, 'rent', 'Maple Street Apartments', 'Laptop'],
	[2, 'spent', 26000, 'tithe', 'Church', 'Laptop'],
	[3, 'spent', 24350, 'groceries', 'Corner Market', "Sam's phone"],
	[5, 'spent', 64000, 'christmas', 'Toy Shop', "Alex's phone"],
	[8, 'spent', 11800, 'utilities', 'City Power', 'Laptop'],
	[10, 'spent', 18125, 'groceries', 'Corner Market', "Alex's phone"],
	[11, 'received', 1275, 'groceries', 'Corner Market', "Alex's phone"],
	[12, 'spent', 9400, 'eating-out', 'Pizza Night', "Sam's phone"],
	[14, 'spent', 6900, 'eating-out', 'Taco Stand', "Alex's phone"],
	[15, 'received', 170000, 'paychecks', 'Northside Dental', 'Laptop'],
	[16, 'spent', 26000, 'tithe', 'Church', 'Laptop'],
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
					{ id: 'christmas', name: 'Christmas', group: 'saving', carryover: { from: before, opening: 80000 } },
					{ id: 'car-repairs', name: 'Car repairs', group: 'saving', carryover: { from: before, opening: 30000 } },
				],
			},
			currency,
		),
		months: {
			[before]: { planned: PLANNED, transactions: transactions(before, LAST_MONTH) },
			[month]: { planned: PLANNED, transactions: transactions(month, THIS_MONTH) },
		},
	};
}
