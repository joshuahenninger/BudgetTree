import { describe, expect, test } from 'vitest';
import { applyEdit } from '../src/edits.ts';
import type { Books, Day, Transaction } from '../src/files.ts';
import { viewMonth } from '../src/math.ts';
import { likelyIncome, suggestPayees } from '../src/payees.ts';
import { sampleBooks } from '../src/sample.ts';
import { starterBooks } from '../src/starter.ts';

const TODAY = '2026-12-22';
const sample = sampleBooks('2026-12');
const names = (books: Books, type: Transaction['type'], typed: string) => suggestPayees(books, type, typed, TODAY).map(({ name }) => name);

function withPayee(books: Books, id: string, date: Day, payee: string, line: string): Books {
	return applyEdit(books, { kind: 'transaction', id, transaction: { type: 'spent', date, amount: 500, line, payee, by: 'Laptop', edited: `${date}T12:00:00.000Z` } });
}

describe('payee suggestions', () => {
	test('start with the payees used most, and break ties by the last one used', () => {
		expect(names(sample, 'spent', '')).toEqual(['Church', 'Corner Market', 'Taco Stand', 'Pizza Night', 'City Power', 'Maple Street Apartments', 'Toy Shop']);
	});

	test('count only the last 90 days, so an old favorite drops down', () => {
		const old = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'].reduce((books, day) => withPayee(books, day, day, 'Old Gym', 'tithe'), sample);
		expect(names(old, 'spent', '').at(-1)).toBe('Old Gym');
	});

	test('match any part of the name, and put names that start with it first', () => {
		expect(names(sample, 'spent', 'C')).toEqual(['Church', 'Corner Market', 'City Power', 'Taco Stand']);
		expect(names(sample, 'spent', ' taco ')).toEqual(['Taco Stand']);
		expect(names(sample, 'spent', 'zzz')).toEqual([]);
	});

	test('fill in the category last used, whatever the capital letters', () => {
		const books = withPayee(sample, 'new', '2026-12-20', 'corner market', 'eating-out');
		expect(suggestPayees(books, 'spent', 'corner', TODAY)).toEqual([{ name: 'corner market', line: 'eating-out' }]);
	});

	test('remember the last real category, not Unknown', () => {
		const books = withPayee(withPayee(sample, 'new', '2026-12-20', 'Corner Market', 'unknown'), 'other', '2026-12-20', 'Tea House', 'unknown');
		expect(suggestPayees(books, 'spent', 'corner', TODAY)).toEqual([{ name: 'Corner Market', line: 'groceries' }]);
		expect(suggestPayees(books, 'spent', 'tea', TODAY)).toEqual([{ name: 'Tea House', line: null }]);
	});

	test('for money received, offer stores only once something is typed', () => {
		expect(names(sample, 'received', '')).toEqual(['Northside Dental', 'Corner Market']);
		expect(suggestPayees(sample, 'received', 'toy', TODAY)).toEqual([{ name: 'Toy Shop', line: 'christmas' }]);
	});
});

describe('the income that money received goes to', () => {
	const empty = starterBooks('USD');
	const withIncome = (planned: Record<string, number>): Books => ({ budget: { ...empty.budget, income: Object.keys(planned).map((id) => ({ id, name: id })) }, months: { '2026-12': { planned, transactions: {} } }, bank: [], accounts: [], orders: [], rules: [] });
	const receive = (books: Books, day: Day, payee: string, line: string, amount: number) =>
		applyEdit(books, { kind: 'transaction', id: `${day}-${payee}`, transaction: { type: 'received', date: day, amount, line, payee, by: 'Phone', edited: `${day}T12:00:00.000Z` } });
	const likely = (books: Books, month: string, payee: string, amount: number) => likelyIncome(books, payee, amount, viewMonth(books, month, month).income);

	const lines = receive(withIncome({ 'check-1': 170000, 'check-2': 170000, side: 30000 }), '2026-12-01', 'Clinic', 'check-1', 160000);
	const january = receive(receive(lines, '2026-12-15', 'Clinic', 'check-2', 170000), '2027-01-02', 'Clinic', 'check-1', 175000);

	test('is the next paycheck, even after a short one', () => {
		expect(likely(lines, '2026-12', 'clinic', 172000)).toBe('check-2');
		expect(likely(january, '2027-01', 'Clinic', 172000)).toBe('check-2');
	});

	test('is the first paycheck again in a new month', () => {
		const started = applyEdit(receive(lines, '2026-12-15', 'Clinic', 'check-2', 170000), { kind: 'start-month', month: '2027-01' });
		expect(likely(started, '2027-01', 'Clinic', 172000)).toBe('check-1');
	});

	test('is the paycheck that expects the closest amount, when they differ', () => {
		const uneven = receive(receive(withIncome({ big: 200000, small: 90000 }), '2026-12-01', 'Clinic', 'big', 200000), '2026-12-15', 'Clinic', 'small', 90000);
		const started = applyEdit(uneven, { kind: 'start-month', month: '2027-01' });
		expect(likely(started, '2027-01', 'Clinic', 95000)).toBe('small');
		expect(likely(started, '2027-01', 'Clinic', 190000)).toBe('big');
	});

	test('is never income that another payee pays', () => {
		const both = receive(lines, '2026-12-20', 'Bake sale', 'side', 10000);
		const started = applyEdit(both, { kind: 'start-month', month: '2027-01' });
		expect(likely(started, '2027-01', 'Bake sale', 170000)).toBe('side');
		expect(likely(started, '2027-01', 'Clinic', 30000)).toBe('check-1');
	});

	test('is unknown when every paycheck came in, or only a much bigger or smaller one is new', () => {
		expect(likely(sample, '2026-12', 'Northside Dental', 170000)).toBeNull();
		const one = receive(withIncome({ 'check-1': 170000, side: 30000 }), '2026-12-01', 'Clinic', 'check-1', 160000);
		expect(likely(one, '2026-12', 'Clinic', 170000)).toBeNull();
	});
});
