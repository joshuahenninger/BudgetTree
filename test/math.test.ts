import { describe, expect, test } from 'vitest';
import type { Amount, Budget, MonthFile, Transaction } from '../src/files.ts';
import { type MonthView, type Plans, canMatchSpent, moneyFlow, startMonth, viewMonth } from '../src/math.ts';
import { sampleBooks } from '../src/sample.ts';

const budget: Budget = {
	version: 1,
	income: [{ id: 'pay', name: 'Paychecks' }],
	groups: [{ id: 'all', name: 'Everything' }],
	categories: [
		{ id: 'food', name: 'Groceries', group: 'all' },
		{ id: 'gifts', name: 'Christmas', group: 'all', carryover: { from: '2026-10', opening: 5000 } },
	],
};

type Entry = [type: Transaction['type'], amount: Amount, line: string];

function month(name: string, planned: Record<string, Amount>, ...entries: Entry[]): Record<string, MonthFile> {
	const transactions = entries.map(([type, amount, line], index): [string, Transaction] => [
		`${name}-${index}`,
		{ type, amount, line, date: `${name}-05`, payee: 'Shop', by: 'Phone', edited: `${name}-05T12:00:00.000Z` },
	]);
	return { [name]: { planned, transactions: Object.fromEntries(transactions) } };
}

const categoriesOf = (view: MonthView) => view.groups.flatMap((group) => group.categories);
const leftIn = (books: Plans, name: string, id: string) => categoriesOf(viewMonth(books, name, name)).find((category) => category.id === id)?.left;

test('the sample month matches the example in the spec', () => {
	const view = viewMonth(sampleBooks('2026-12'), '2026-12', '2026-12');
	expect(view.leftToBudget).toBe(0);
	expect(view.income).toEqual([
		{ id: 'paycheck-1', name: 'Paycheck 1', archived: false, planned: 170000, received: 170000, counted: 170000 },
		{ id: 'paycheck-2', name: 'Paycheck 2', archived: false, planned: 170000, received: 170000, counted: 170000 },
	]);
	expect(categoriesOf(view).map(({ name, planned, left }) => [name, planned, left])).toEqual([
		['Tithe', 52000, 0],
		['Rent', 165000, 0],
		['Utilities', 23000, 11200],
		['Groceries', 60000, 18800],
		['Eating out', 15000, -1300],
		['Christmas', 10000, 36000],
		['Car repairs', 15000, 60000],
	]);
});

describe('left to budget', () => {
	test('is planned income less planned categories', () => {
		expect(viewMonth({ budget, months: month('2026-12', { pay: 100000, food: 60000, gifts: 15000 }) }, '2026-12', '2026-12').leftToBudget).toBe(25000);
	});

	test('goes below zero when too much is planned', () => {
		expect(viewMonth({ budget, months: month('2026-12', { pay: 50000, food: 60000 }) }, '2026-12', '2026-12').leftToBudget).toBe(-10000);
	});

	test('ignores what was spent and refunded', () => {
		const months = month('2026-12', { pay: 100000, food: 100000 }, ['received', 1000, 'food'], ['spent', 30000, 'food']);
		expect(viewMonth({ budget, months }, '2026-12', '2026-12').leftToBudget).toBe(0);
	});

	test('carries what had no job, and what was planned past the income', () => {
		const months = { ...month('2026-10', { pay: 100000, food: 60000 }), ...month('2026-11', { pay: 100000, food: 60000 }), ...month('2026-12', { pay: 100000, food: 100000 }) };
		expect(viewMonth({ budget, months }, '2026-12', '2026-12')).toMatchObject({ carriedIn: 80000, leftToBudget: 80000 });
		expect(viewMonth({ budget, months: { ...months, ...month('2026-10', { pay: 50000, food: 60000 }) } }, '2026-11', '2026-11')).toMatchObject({ carriedIn: -10000, leftToBudget: 30000 });
	});
});

describe('income that differs from the plan', () => {
	const two: Budget = { ...budget, income: [...budget.income, { id: 'side', name: 'Side job' }] };
	const planned = { pay: 100000, side: 20000, food: 120000 };
	const left = (now: string, ...entries: Entry[]) => viewMonth({ budget: two, months: month('2026-12', planned, ...entries) }, '2026-12', now).leftToBudget;

	test('extra and short both count as soon as they are entered', () => {
		expect(left('2026-12', ['received', 115000, 'pay'])).toBe(15000);
		expect(left('2026-12', ['received', 90000, 'pay'])).toBe(-10000);
		expect(left('2026-12', ['received', 90000, 'pay'], ['received', 25000, 'side'])).toBe(-5000);
	});

	test('income that has not come counts as planned until the month is over', () => {
		expect(left('2026-12', ['received', 100000, 'pay'])).toBe(0);
		expect(left('2027-01', ['received', 100000, 'pay'])).toBe(-20000);
	});

	test('a month with no income entered keeps its plan', () => {
		expect(left('2027-01', ['spent', 5000, 'food'], ['received', 1000, 'food'])).toBe(0);
	});

	test('the difference carries to the next month', () => {
		const months = { ...month('2026-12', planned, ['received', 90000, 'pay']), ...month('2027-01', planned) };
		expect(viewMonth({ budget: two, months }, '2027-01', '2026-12')).toMatchObject({ carriedIn: -10000, leftToBudget: -10000 });
		expect(viewMonth({ budget: two, months }, '2027-01', '2027-01')).toMatchObject({ carriedIn: -30000, leftToBudget: -30000 });
	});
});

describe('left in a category', () => {
	test('a refund gives money back', () => {
		const months = month('2026-12', { food: 60000 }, ['spent', 45000, 'food'], ['received', 1999, 'food']);
		expect(leftIn({ budget, months }, '2026-12', 'food')).toBe(16999);
	});

	test('cents add up exactly', () => {
		const months = month('2026-12', { food: 100 }, ...Array.from({ length: 10 }, (): Entry => ['spent', 10, 'food']));
		expect(leftIn({ budget, months }, '2026-12', 'food')).toBe(0);
	});
});

describe('from month to month', () => {
	const months = {
		...month('2026-09', { food: 60000, gifts: 99900 }),
		...month('2026-10', { food: 60000, gifts: 10000 }, ['spent', 10000, 'food'], ['spent', 2500, 'gifts']),
		...month('2026-11', { food: 60000, gifts: 10000 }, ['spent', 70000, 'food'], ['spent', 40000, 'gifts']),
		...month('2026-12', { food: 60000, gifts: 10000 }),
	};

	test('a category carries what is left over', () => {
		expect(leftIn({ budget, months }, '2026-09', 'food')).toBe(60000);
		expect(leftIn({ budget, months }, '2026-10', 'food')).toBe(60000 + 60000 - 10000);
		expect(leftIn({ budget, months }, '2026-12', 'food')).toBe(160000);
	});

	test('an opening amount replaces the balance from before it, and overspending carries', () => {
		expect(leftIn({ budget, months }, '2026-10', 'gifts')).toBe(5000 + 10000 - 2500);
		expect(leftIn({ budget, months }, '2026-11', 'gifts')).toBe(-17500);
		expect(leftIn({ budget, months }, '2026-12', 'gifts')).toBe(-7500);
	});

	test('a month before the opening amount keeps its own balance', () => {
		expect(leftIn({ budget, months }, '2026-09', 'gifts')).toBe(99900);
	});

	test('a balance survives a month that was skipped, and a year end', () => {
		expect(leftIn({ budget, months: { ...months, ...month('2027-02', { gifts: 1000 }) } }, '2027-02', 'gifts')).toBe(-6500);
	});

	test('later months never change an earlier one', () => {
		const later = { ...months, ...month('2027-01', { gifts: 50000 }, ['spent', 99999, 'gifts']) };
		expect(viewMonth({ budget, months: later }, '2026-12', '2026-12')).toEqual(viewMonth({ budget, months }, '2026-12', '2026-12'));
	});
});

describe('a fresh start', () => {
	const months = {
		...month('2026-11', { food: 60000 }, ['spent', 1000, 'food']),
		...month('2026-12', { pay: 100000 }, ['received', 120000, 'pay'], ['spent', 45000, 'food'], ['spent', 2000, 'gifts'], ['spent', 700, 'unknown']),
		...month('2027-01', { pay: 100000, food: 45000 }),
		...month('2027-02', { pay: 100000, food: 45000 }),
	};
	const fresh = { budget: { ...budget, freshFrom: '2027-01' }, months };
	const january = viewMonth(fresh, '2027-01', '2027-01');

	test('carries nothing in from before it', () => {
		expect(january).toMatchObject({ carriedIn: 0, leftToBudget: 55000, unknown: { count: 0, left: 0 } });
		expect(categoriesOf(january).map(({ name, carriedIn, left }) => [name, carriedIn, left])).toEqual([
			['Groceries', 0, 45000],
			['Christmas', 0, 0],
		]);
	});

	test('carries from its own month on', () => {
		expect(viewMonth(fresh, '2027-02', '2027-01')).toMatchObject({ carriedIn: 55000, leftToBudget: 110000 });
		expect(leftIn(fresh, '2027-02', 'food')).toBe(90000);
	});

	test('leaves the months before it as they were', () => {
		expect(viewMonth(fresh, '2026-12', '2026-12')).toEqual(viewMonth({ budget, months }, '2026-12', '2026-12'));
	});

	test('counts an amount that was already saved when it began', () => {
		const saved = budget.categories.map((each) => (each.id === 'gifts' ? { ...each, carryover: { from: '2027-01', opening: 30000 } } : each));
		expect(leftIn({ ...fresh, budget: { ...fresh.budget, categories: saved } }, '2027-01', 'gifts')).toBe(30000);
	});
});

describe('what came in and went out', () => {
	test('the sample month adds up, with the most spent first', () => {
		const { received, spent, lines } = moneyFlow(sampleBooks('2026-12'), '2026-12');
		expect([received, spent]).toEqual([340000, 352700]);
		expect(lines.map(({ id, spent: amount, count }) => [id, amount, count])).toEqual([
			['rent', 165000, 1],
			['christmas', 64000, 1],
			['tithe', 52000, 2],
			['groceries', 43600, 2],
			['eating-out', 16300, 2],
			['utilities', 11800, 1],
		]);
		expect(lines.find(({ id }) => id === 'eating-out')?.payees).toEqual([
			{ name: 'Pizza Night', spent: 9400, count: 1 },
			{ name: 'Taco Stand', spent: 6900, count: 1 },
		]);
	});

	test('one payee is one line, however it was typed, and a refund lowers it', () => {
		const books = { budget, months: month('2026-12', {}, ['spent', 5000, 'food'], ['spent', 3000, 'food'], ['received', 1000, 'food']) };
		Object.values(books.months['2026-12']!.transactions)[1]!.payee = 'SHOP';
		expect(moneyFlow(books, '2026-12').lines).toEqual([{ id: 'food', spent: 7000, count: 2, payees: [{ name: 'Shop', spent: 7000, count: 2 }] }]);
	});

	test('what has no category still counts, on the side the money went', () => {
		const books = { budget, months: month('2026-12', {}, ['spent', 5000, 'unknown'], ['spent', 200, 'a-deleted-category'], ['received', 9000, 'unknown']) };
		expect(moneyFlow(books, '2026-12')).toMatchObject({ received: 9000, spent: 5200, lines: [{ id: 'unknown', spent: 5200, count: 2 }] });
	});

	test('nothing from another month is in it', () => {
		expect(moneyFlow({ budget, months: month('2026-11', {}, ['spent', 5000, 'food']) }, '2026-12')).toEqual({ received: 0, spent: 0, lines: [] });
	});
});

describe('starting a month', () => {
	const months = { ...month('2026-10', { pay: 90000, food: 90000 }), ...month('2026-11', { pay: 100000, food: 70000, gifts: 30000 }, ['spent', 5000, 'food']) };

	test('copies the latest plan and none of the spending', () => {
		expect(startMonth({ budget, months }, '2026-12')).toEqual({ planned: { pay: 100000, food: 70000, gifts: 30000 }, transactions: {} });
	});

	test('copies from before the month, not after it', () => {
		expect(startMonth({ budget, months: { ...month('2026-10', { food: 90000 }), ...month('2026-12', { food: 1 }) } }, '2026-11').planned).toEqual({ food: 90000 });
	});

	test('leaves out archived categories', () => {
		const archived: Budget = { ...budget, categories: budget.categories.map((category) => (category.id === 'gifts' ? { ...category, archived: true } : category)) };
		expect(startMonth({ budget: archived, months }, '2026-12').planned).toEqual({ pay: 100000, food: 70000 });
	});

	test('never replaces a month that has started', () => {
		expect(startMonth({ budget, months }, '2026-10')).toEqual({ planned: { pay: 90000, food: 90000 }, transactions: {} });
	});

	test('a first month starts empty', () => {
		expect(startMonth({ budget, months: {} }, '2026-12')).toEqual({ planned: {}, transactions: {} });
		expect(viewMonth({ budget, months: {} }, '2026-12', '2026-12')).toMatchObject({ started: false, leftToBudget: 0 });
	});
});

describe('unknown', () => {
	const planned = { pay: 100000, food: 95000 };
	const months = {
		...month('2026-11', planned, ['received', 100000, 'pay'], ['spent', 4000, 'unknown']),
		...month('2026-12', planned, ['received', 100000, 'pay'], ['spent', 30000, 'food'], ['spent', 2500, 'a-deleted-category'], ['received', 1000, 'unknown']),
	};
	const view = (name: string) => viewMonth({ budget, months }, name, '2026-12');

	test('holds what has no category, or one that is gone, until it is sorted', () => {
		expect(view('2026-11').unknown).toEqual({ count: 1, left: -4000 });
		expect(view('2026-12').unknown).toEqual({ count: 3, left: -5500 });
		expect(viewMonth({ budget, months: month('2026-12', planned, ['spent', 30000, 'food']) }, '2026-12', '2026-12').unknown).toEqual({ count: 0, left: 0 });
	});

	test('makes the numbers add up to the money that is really there', () => {
		const { leftToBudget, unknown } = view('2026-12');
		const inCategories = categoriesOf(view('2026-12')).reduce((sum, { left }) => sum + left, 0);
		const opening = 5000;
		expect(leftToBudget + inCategories + unknown.left).toBe(opening + 100000 + 100000 + 1000 - 4000 - 30000 - 2500);
	});
});

describe('a plan can match what was spent', () => {
	const canMatch = (planned: Record<string, Amount>, ...entries: Entry[]) => {
		const food = categoriesOf(viewMonth({ budget, months: month('2026-12', planned, ...entries) }, '2026-12', '2026-12')).find(({ id }) => id === 'food');
		return canMatchSpent(food!);
	};

	test('when more or less was spent than planned', () => {
		expect(canMatch({ food: 15000 }, ['spent', 16300, 'food'])).toBe(true);
		expect(canMatch({ food: 60000 }, ['spent', 41200, 'food'])).toBe(true);
		expect(canMatch({}, ['spent', 500, 'food'])).toBe(true);
	});

	test('but not when it already does, after any refund', () => {
		expect(canMatch({ food: 15000 }, ['spent', 16300, 'food'], ['received', 1300, 'food'])).toBe(false);
	});

	test('but not when nothing was spent, or refunds came to more', () => {
		expect(canMatch({ food: 15000 })).toBe(false);
		expect(canMatch({ food: 15000 }, ['spent', 500, 'food'], ['received', 800, 'food'])).toBe(false);
	});
});

describe('what a month shows', () => {
	const archived: Budget = { ...budget, categories: [{ id: 'food', name: 'Groceries', group: 'all' }, { id: 'pet', name: 'Pet', group: 'all', archived: true }] };
	const shown = (books: Plans, name: string) => categoriesOf(viewMonth(books, name, name)).map((category) => category.name);

	test('an archived category shows only in months where it holds money', () => {
		const december = month('2026-12', { food: 100 });
		const spent = { ...month('2026-11', { pet: 4000 }, ['spent', 4000, 'pet']), ...december };
		expect(shown({ budget: archived, months: spent }, '2026-11')).toEqual(['Groceries', 'Pet']);
		expect(shown({ budget: archived, months: spent }, '2026-12')).toEqual(['Groceries']);
		const unspent = { ...month('2026-11', { pet: 4000 }), ...december };
		expect(shown({ budget: archived, months: unspent }, '2026-12')).toEqual(['Groceries', 'Pet']);
	});

	test('a category whose group is gone still shows', () => {
		const books = { budget: { ...budget, groups: [] }, months: month('2026-12', { food: 100 }) };
		expect(viewMonth(books, '2026-12', '2026-12').groups.map((group) => group.name)).toEqual(['Other']);
		expect(shown(books, '2026-12')).toEqual(['Groceries', 'Christmas']);
	});
});
