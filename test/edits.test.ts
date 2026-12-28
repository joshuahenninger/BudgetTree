import { describe, expect, test } from 'vitest';
import { type Edit, applyEdit, describeEdits, editTime, planFromSpending } from '../src/edits.ts';
import { type Books, type Transaction, changedFiles, readBooks } from '../src/files.ts';
import { mostToMoveBack, viewMonth } from '../src/math.ts';
import { sampleBooks } from '../src/sample.ts';

const sample = sampleBooks('2026-12');
const after = (...edits: Edit[]): Books => edits.reduce(applyEdit, sample);
const category = (books: Books, id: string) => books.budget.categories.find((each) => each.id === id);

describe('planning', () => {
	test('changes one amount in one month', () => {
		const books = after({ kind: 'plan', month: '2026-12', line: 'groceries', amount: 65000 });
		expect(books.months['2026-12']!.planned).toEqual({ ...sample.months['2026-12']!.planned, groceries: 65000 });
		expect(books.months['2026-11']).toEqual(sample.months['2026-11']);
		expect(viewMonth(books, '2026-12', '2026-12').leftToBudget).toBe(-5000);
	});

	test('zero takes the amount out of the file', () => {
		expect(after({ kind: 'plan', month: '2026-12', line: 'groceries', amount: 0 }).months['2026-12']!.planned).not.toHaveProperty('groceries');
	});

	test('in a month that has not started, starts it from the last plan', () => {
		const january = after({ kind: 'plan', month: '2027-01', line: 'rent', amount: 170000 }).months['2027-01']!;
		expect(january.planned).toEqual({ ...sample.months['2026-12']!.planned, rent: 170000 });
	});

	test('starting a month twice keeps what was planned in between', () => {
		const books = after({ kind: 'start-month', month: '2027-01' }, { kind: 'plan', month: '2027-01', line: 'rent', amount: 170000 }, { kind: 'start-month', month: '2027-01' });
		expect(books.months['2027-01']!.planned.rent).toBe(170000);
	});
});

describe('planning a month from what the last one spent', () => {
	const plannedIn = (books: Books, month: string) => books.months[month]!.planned;
	const usual = plannedIn(sample, '2026-12');

	test('each category gets what was spent, and one with nothing spent keeps its plan', () => {
		const january = plannedIn(planFromSpending(sample, '2026-12', false).edits.reduce(applyEdit, sample), '2027-01');
		expect(january).toEqual({ 'paycheck-1': 170000, 'paycheck-2': 170000, tithe: 52000, rent: 165000, utilities: 11800, groceries: 43600, 'eating-out': 16300, christmas: 64000, 'car-repairs': 15000 });
	});

	test('income gets what came in only when nothing is planned for it', () => {
		const books = after({ kind: 'plan', month: '2026-12', line: 'paycheck-1', amount: 0 }, { kind: 'plan', month: '2026-12', line: 'paycheck-2', amount: 150000 });
		expect(plannedIn(planFromSpending(books, '2026-12', false).edits.reduce(applyEdit, books), '2027-01')).toMatchObject({ 'paycheck-1': 170000, 'paycheck-2': 150000 });
	});

	test('an archived category is left out', () => {
		const books = after({ kind: 'category', id: 'christmas', change: { archived: true } });
		expect(plannedIn(planFromSpending(books, '2026-12', false).edits.reduce(applyEdit, books), '2027-01')).not.toHaveProperty('christmas');
	});

	test('a fresh start leaves only the new plan, even when money had been moved back', () => {
		const books = after({ kind: 'move-back', month: '2027-01', line: 'christmas', amount: 36000 });
		const { edits, undo } = planFromSpending(books, '2026-12', true);
		const planned = edits.reduce(applyEdit, books);
		const { carriedIn, leftToBudget } = viewMonth(planned, '2027-01', '2027-01');
		expect([carriedIn, leftToBudget]).toEqual([0, 340000 - 52000 - 165000 - 11800 - 43600 - 16300 - 64000 - 15000]);
		expect(undo.reduce(applyEdit, planned)).toEqual(books);
	});

	test('undo brings back the plan that was copied', () => {
		const { edits, undo } = planFromSpending(sample, '2026-12', false);
		expect(plannedIn(undo.reduce(applyEdit, edits.reduce(applyEdit, sample)), '2027-01')).toEqual(usual);
	});
});

describe('starting fresh', () => {
	const start: Edit = { kind: 'fresh-start', month: '2027-01' };

	test('is kept in the budget file, and can be taken back', () => {
		const books = after({ kind: 'currency', currency: 'EUR' }, start);
		const files = changedFiles(null, books);
		expect(Object.keys(JSON.parse(files['budget.json']!)).slice(0, 3)).toEqual(['version', 'currency', 'freshFrom']);
		expect(readBooks(files)).toEqual({ books });
		expect(applyEdit(after(start), { kind: 'fresh-start', month: null })).toEqual(sample);
	});

	test('the history says so', () => {
		expect(describeEdits(sample, after(start), [start])).toBe('Start fresh in January 2027');
	});
});

describe('categories', () => {
	test('a new one goes at the end of the list with no extra fields', () => {
		expect(after({ kind: 'category', id: 'gym', change: { name: 'Gym', group: 'giving' } }).budget.categories.at(-1)).toEqual({ id: 'gym', name: 'Gym', group: 'giving' });
	});

	test('two people changing different things about one category both get their change', () => {
		const books = after({ kind: 'category', id: 'groceries', change: { name: 'Food at home' } }, { kind: 'category', id: 'groceries', change: { group: 'housing' } });
		expect(category(books, 'groceries')).toEqual({ id: 'groceries', name: 'Food at home', group: 'housing' });
	});

	test('an amount already saved is what the category starts with, and can be taken away', () => {
		const on = after({ kind: 'category', id: 'groceries', change: { carryover: { from: '2026-12', opening: 2500 } } });
		expect(viewMonth(on, '2026-12', '2026-12').groups[2]!.categories[0]).toMatchObject({ carriedIn: 2500, left: 18900 });
		expect(category(applyEdit(on, { kind: 'category', id: 'groceries', change: { carryover: null } }), 'groceries')).toEqual(category(sample, 'groceries'));
	});

	test('archiving and bringing back leaves everything else alone', () => {
		const archived = after({ kind: 'category', id: 'christmas', change: { archived: true } });
		expect(category(archived, 'christmas')).toEqual({ ...category(sample, 'christmas'), archived: true });
		expect(applyEdit(archived, { kind: 'category', id: 'christmas', change: { archived: false } })).toEqual(sample);
	});
});

describe('deleting', () => {
	test('removes something that was never used', () => {
		const added = after({ kind: 'group', id: 'fun', change: { name: 'Fun' } }, { kind: 'category', id: 'gym', change: { name: 'Gym', group: 'fun' } });
		const books = [{ kind: 'delete', id: 'gym' } as const, { kind: 'delete', id: 'fun' } as const].reduce(applyEdit, added);
		expect(books).toEqual(sample);
	});

	test('keeps a category that has been used, and a group that has categories', () => {
		expect(after({ kind: 'delete', id: 'groceries' }, { kind: 'delete', id: 'food' }, { kind: 'delete', id: 'paycheck-1' })).toEqual(sample);
	});
});

describe('transactions', () => {
	const lunch: Transaction = { type: 'spent', date: '2026-12-20', amount: 1450, line: 'eating-out', payee: 'Taco Stand', by: 'Laptop', edited: '2026-12-20T18:00:00.000Z' };
	const add: Edit = { kind: 'transaction', id: 'lunch', transaction: lunch };
	const change = (fields: Partial<Transaction>, edited: string): Edit => ({ kind: 'transaction', id: 'lunch', transaction: { ...lunch, ...fields, edited } });
	const placesOf = (books: Books, id: string) => Object.keys(books.months).filter((month) => books.months[month]!.transactions[id]);
	const eatingOut = (books: Books) => viewMonth(books, '2026-12', '2026-12').groups[2]!.categories[1]!.left;

	test('adding one takes the money out of its category', () => {
		expect(eatingOut(sample)).toBe(-1300);
		expect(eatingOut(after(add))).toBe(-2750);
	});

	test('changing one keeps its place in the list', () => {
		const books = after(add, { kind: 'transaction', id: '2026-12-3', transaction: { ...sample.months['2026-12']!.transactions['2026-12-3']!, amount: 30000, edited: '2026-12-21T00:00:00.000Z' } });
		expect(Object.keys(books.months['2026-12']!.transactions).indexOf('2026-12-3')).toBe(2);
		expect(books.months['2026-12']!.transactions['2026-12-3']!.amount).toBe(30000);
	});

	test('a new date moves it to that month and leaves no copy', () => {
		const books = after(add, change({ date: '2026-11-30' }, '2026-12-20T19:00:00.000Z'));
		expect(placesOf(books, 'lunch')).toEqual(['2026-11']);
		expect(eatingOut(books), 'it still counts, because November carries into December').toBe(-2750);
	});

	test('one in a month that has not started brings the plan with it', () => {
		const january = after(change({ date: '2027-01-02' }, lunch.edited)).months['2027-01']!;
		expect(january.planned).toEqual(sample.months['2026-12']!.planned);
		expect(january.transactions).toEqual({ lunch: { ...lunch, date: '2027-01-02' } });
	});

	test('when two devices change one, the later change wins in either order', () => {
		const early = change({ amount: 2000 }, '2026-12-20T19:00:00.000Z');
		const late = change({ date: '2026-11-30', amount: 3000 }, '2026-12-20T20:00:00.000Z');
		for (const books of [after(add, early, late), after(add, late, early)]) {
			expect(placesOf(books, 'lunch')).toEqual(['2026-11']);
			expect(books.months['2026-11']!.transactions.lunch!.amount).toBe(3000);
		}
	});

	test('a change counts even when the last one came from a clock that runs ahead', () => {
		const ahead = { ...lunch, edited: '2999-01-01T00:00:00.000Z' };
		const books = after({ ...add, transaction: ahead }, change({ amount: 2000 }, editTime(ahead)));
		expect(books.months['2026-12']!.transactions.lunch).toEqual({ ...lunch, amount: 2000, edited: '2999-01-01T00:00:00.001Z' });
	});

	test('deleting one gives the money back, and putting it back takes it again', () => {
		const deleted = after(add, { kind: 'delete-transaction', id: 'lunch' });
		expect(deleted).toEqual(sample);
		expect(eatingOut(applyEdit(deleted, add))).toBe(-2750);
	});

	test('the history says what happened', () => {
		const added = after(add);
		const bigger = change({ amount: 2000 }, '2026-12-20T19:00:00.000Z');
		expect(describeEdits(sample, added, [add])).toBe('Add Taco Stand $14.50');
		expect(describeEdits(added, applyEdit(added, bigger), [bigger])).toBe('Change Taco Stand $20.00');
		expect(describeEdits(added, sample, [{ kind: 'delete-transaction', id: 'lunch' }])).toBe('Delete Taco Stand');
	});
});

describe('moving carryover money back to the budget', () => {
	const move = (amount: number, month = '2026-12'): Edit => ({ kind: 'move-back', month, line: 'christmas', amount });
	const christmas = (books: Books, month: string) => viewMonth(books, month, month).groups[3]!.categories.find(({ id }) => id === 'christmas');

	test('raises left to budget and lowers the category by the same amount', () => {
		const january = after(move(36000, '2027-01'));
		expect(viewMonth(january, '2027-01', '2027-01').leftToBudget).toBe(36000);
		expect(christmas(january, '2027-01')).toMatchObject({ carriedIn: 36000, movedBack: 36000, planned: 10000, left: 10000 });
		expect(describeEdits(sample, january, [move(36000, '2027-01')])).toBe('Move $360.00 from Christmas back to the budget in January 2027');
	});

	test('happens once, so the next month copies the plan and carries what is left', () => {
		const february = after(move(36000, '2027-01'), { kind: 'start-month', month: '2027-02' });
		expect(viewMonth(february, '2027-02', '2027-02')).toMatchObject({ carriedIn: 36000, leftToBudget: 36000 });
		expect(christmas(february, '2027-02')).toMatchObject({ carriedIn: 10000, movedBack: 0, planned: 10000, left: 20000 });
	});

	test('sets the amount instead of adding to it, and zero undoes it', () => {
		expect(after(move(5000), move(2000))).toEqual(after(move(2000)));
		expect(after(move(5000), move(0))).toEqual(sample);
	});

	test('offers what was carried in and is still there', () => {
		const most = (books: Books, month: string) => mostToMoveBack(christmas(books, month)!);
		const january = after({ kind: 'start-month', month: '2027-01' });
		expect(most(sample, '2026-12')).toBe(36000);
		expect(most(january, '2027-01')).toBe(36000);
		expect(most(applyEdit(january, move(20000, '2027-01')), '2027-01')).toBe(36000);
		expect(most(applyEdit(january, { kind: 'category', id: 'christmas', change: { carryover: { from: '2027-01', opening: -500 } } }), '2027-01')).toBe(0);
	});

	test('keeps the category from being deleted', () => {
		const books = after({ kind: 'category', id: 'trip', change: { name: 'Trip', group: 'saving', carryover: { from: '2026-12', opening: 9000 } } }, { kind: 'move-back', month: '2026-12', line: 'trip', amount: 9000 });
		expect(applyEdit(books, { kind: 'delete', id: 'trip' })).toEqual(books);
	});
});

describe('currency', () => {
	const change = (currency: string): Edit => ({ kind: 'currency', currency });
	const empty: Books = { budget: { ...sample.budget, categories: [{ id: 'rent', name: 'Rent', group: 'housing' }] }, months: { '2026-12': { planned: {}, transactions: {} } }, bank: [], accounts: [], orders: [], rules: [] };

	test('changes the name of the money and leaves the amounts alone', () => {
		const euros = after(change('EUR'));
		expect(euros).toEqual({ ...sample, budget: { ...sample.budget, currency: 'EUR' } });
		expect(applyEdit(euros, change('USD'))).toEqual(sample);
		expect(describeEdits(sample, euros, [change('EUR')])).toBe('Change the currency to EUR');
		expect(describeEdits(euros, euros, [{ kind: 'plan', month: '2026-12', line: 'groceries', amount: 65050 }])).toBe('Plan €650.50 for Groceries in December 2026');
	});

	test('can change to one with other decimals only while the budget has no amounts', () => {
		expect(applyEdit(empty, change('JPY')).budget.currency).toBe('JPY');
		expect(after(change('JPY'))).toEqual(sample);
		const planned = applyEdit(empty, { kind: 'plan', month: '2026-12', line: 'rent', amount: 100 });
		expect(applyEdit(planned, change('KWD'))).toEqual(planned);
		const saved = applyEdit(empty, { kind: 'category', id: 'rent', change: { carryover: { from: '2026-12', opening: 100 } } });
		expect(applyEdit(saved, change('KWD'))).toEqual(saved);
	});
});

describe('moving', () => {
	const order = (books: Books) => ({ groups: books.budget.groups.map(({ id }) => id), categories: books.budget.categories.map(({ id }) => id) });
	const move = (list: 'groups' | 'categories', id: string, before: string | null): Edit => ({ kind: 'move', list, id, before });

	test('puts a category before another one, or at the end', () => {
		expect(order(after(move('categories', 'eating-out', 'groceries'))).categories).toEqual(['tithe', 'rent', 'utilities', 'eating-out', 'groceries', 'christmas', 'car-repairs']);
		expect(order(after(move('categories', 'christmas', null))).categories).toEqual(['tithe', 'rent', 'utilities', 'groceries', 'eating-out', 'car-repairs', 'christmas']);
	});

	test('changes only the order of that list', () => {
		const books = after(move('groups', 'saving', 'giving'));
		expect(order(books)).toEqual({ ...order(sample), groups: ['saving', 'giving', 'housing', 'food'] });
		expect(after(move('groups', 'saving', 'giving'), move('groups', 'saving', null))).toEqual(sample);
	});

	test('does nothing when another device deleted either one', () => {
		expect(after(move('categories', 'gone', 'rent'), move('categories', 'rent', 'gone'))).toEqual(sample);
	});

	test('two devices moving different categories both get their move', () => {
		expect(order(after(move('categories', 'eating-out', 'groceries'), move('categories', 'car-repairs', 'christmas'))).categories).toEqual([
			'tithe',
			'rent',
			'utilities',
			'eating-out',
			'groceries',
			'car-repairs',
			'christmas',
		]);
	});
});
