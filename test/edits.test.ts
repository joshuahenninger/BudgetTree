import { describe, expect, test } from 'vitest';
import { type Edit, applyEdit } from '../src/edits.ts';
import type { Books } from '../src/files.ts';
import { viewMonth } from '../src/math.ts';
import { sampleBooks } from '../src/sample.ts';

const sample = sampleBooks('2026-12');
const after = (...edits: Edit[]): Books => edits.reduce(applyEdit, sample);
const category = (books: Books, id: string) => books.budget.categories.find((each) => each.id === id);

describe('planning', () => {
	test('changes one amount in one month', () => {
		const books = after({ kind: 'plan', month: '2026-12', line: 'groceries', amount: 65000 });
		expect(books.months['2026-12']!.planned).toEqual({ ...sample.months['2026-12']!.planned, groceries: 65000 });
		expect(books.months['2026-11']).toEqual(sample.months['2026-11']);
		expect(viewMonth(books, '2026-12').leftToBudget).toBe(-5000);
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

describe('categories', () => {
	test('a new one goes at the end of the list with no extra fields', () => {
		expect(after({ kind: 'category', id: 'gym', change: { name: 'Gym', group: 'giving' } }).budget.categories.at(-1)).toEqual({ id: 'gym', name: 'Gym', group: 'giving' });
	});

	test('two people changing different things about one category both get their change', () => {
		const books = after({ kind: 'category', id: 'groceries', change: { name: 'Food at home' } }, { kind: 'category', id: 'groceries', change: { group: 'housing' } });
		expect(category(books, 'groceries')).toEqual({ id: 'groceries', name: 'Food at home', group: 'housing' });
	});

	test('carryover turns on with an amount already saved, and off again', () => {
		const on = after({ kind: 'category', id: 'groceries', change: { carryover: { from: '2026-12', opening: 2500 } } });
		expect(viewMonth(on, '2026-12').groups[2]!.categories[0]).toMatchObject({ carriedIn: 2500, left: 21300 });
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
		expect(after({ kind: 'delete', id: 'groceries' }, { kind: 'delete', id: 'food' }, { kind: 'delete', id: 'paychecks' })).toEqual(sample);
	});
});
