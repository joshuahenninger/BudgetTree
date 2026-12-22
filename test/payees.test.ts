import { describe, expect, test } from 'vitest';
import { applyEdit } from '../src/edits.ts';
import type { Books, Day, Transaction } from '../src/files.ts';
import { suggestPayees } from '../src/payees.ts';
import { sampleBooks } from '../src/sample.ts';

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

	test('for money received, offer stores only once something is typed', () => {
		expect(names(sample, 'received', '')).toEqual(['Northside Dental', 'Corner Market']);
		expect(suggestPayees(sample, 'received', 'toy', TODAY)).toEqual([{ name: 'Toy Shop', line: 'christmas' }]);
	});
});
