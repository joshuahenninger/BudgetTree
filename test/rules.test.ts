import { describe, expect, test } from 'vitest';
import { checkFiles } from '../src/check.ts';
import { type Edit, applyEdit, describeEdits } from '../src/edits.ts';
import { type Books, type Rule, type Transaction, changedFiles, describeIssue, readBooks } from '../src/files.ts';
import { suggestPayees } from '../src/payees.ts';
import { questionFor, replacedBy, ruleEdits, strayTransactions } from '../src/rules.ts';
import { sampleBooks } from '../src/sample.ts';

const sample = sampleBooks('2026-12');

const from = (payee: string, amount: number, line: string, fields: Partial<Transaction> = {}): Transaction => ({ type: 'received', date: '2026-12-10', amount, line, payee, by: 'Phone', edited: '2026-12-10T12:00:00.000Z', ...fields });
const save = (books: Books, id: string, transaction: Transaction) => applyEdit(books, { kind: 'transaction', id, transaction });
const remember = (books: Books, ...rules: Rule[]) => rules.reduce((before, rule) => applyEdit(before, { kind: 'rule', rule }), books);
const rule = (amount: number, line: string, fields: Partial<Rule> = {}): Rule => ({ payee: 'Kent', type: 'received', amount, line, ...fields });
const usual = (books: Books, payee = 'Kent') => suggestPayees(books, 'received', payee, '2026-12-22')[0]?.line;

const kent = save(sample, 'first', from('Kent', 10000, 'utilities'));

describe('the question about a new rule', () => {
	test('offers to keep either amount, or both', () => {
		expect(questionFor(kent, 'second', from('Kent', 3500, 'eating-out'))).toEqual({
			payee: 'Kent',
			current: null,
			answers: [
				{ rules: [rule(10000, 'utilities')], others: 'eating-out' },
				{ rules: [rule(3500, 'eating-out')], others: 'utilities' },
				{ rules: [rule(10000, 'utilities'), rule(3500, 'eating-out')], others: null },
			],
		});
	});

	test('is the same when the transaction was saved in the old category first', () => {
		const both = save(kent, 'second', from('Kent', 3500, 'utilities', { date: '2026-12-12' }));
		expect(questionFor(both, 'second', from('kent', 3500, 'eating-out', { date: '2026-12-12' }))?.answers.map(({ rules, others }) => [rules.map(({ amount }) => amount), others])).toEqual([
			[[10000], 'eating-out'],
			[[3500], 'utilities'],
			[[10000, 3500], null],
		]);
	});

	test('offers only the new amount when the usual category had several', () => {
		const more = save(kent, 'second', from('Kent', 12000, 'utilities'));
		expect(questionFor(more, 'third', from('Kent', 3500, 'eating-out'))?.answers).toEqual([{ rules: [rule(3500, 'eating-out')], others: 'utilities' }]);
	});

	test.each<[string, Transaction]>([
		['the category is the usual one', from('Kent', 3500, 'utilities')],
		['the amount is the same, so it can not tell them apart', from('Kent', 10000, 'eating-out')],
		['the payee is new', from('Kendra', 3500, 'eating-out')],
		['the money went the other way', from('Kent', 3500, 'eating-out', { type: 'spent' })],
		['nobody knows the category yet', from('Kent', 3500, 'unknown')],
		['it is a paycheck', from('Kent', 3500, 'paycheck-1')],
	])('is not asked when %s', (_, transaction) => {
		expect(questionFor(kent, 'second', transaction)).toBeNull();
	});

	test('is not asked about the only transaction from a payee', () => {
		expect(questionFor(kent, 'first', from('Kent', 10000, 'eating-out'))).toBeNull();
	});

	test('is not asked when paychecks are what the payee usually sends', () => {
		expect(questionFor(sample, 'new', from('Northside Dental', 3500, 'eating-out'))).toBeNull();
	});
});

test('an amount that has a rule asks whether to change it', () => {
	const ruled = remember(kent, rule(10000, 'utilities'));
	expect(questionFor(ruled, 'second', from('KENT', 10000, 'utilities'))).toBeNull();
	expect(questionFor(ruled, 'second', from('Kent', 10000, 'eating-out'))).toEqual({
		payee: 'Kent',
		current: rule(10000, 'utilities'),
		answers: [{ rules: [rule(10000, 'eating-out')], others: null }],
	});
});

describe("a payee's usual category", () => {
	const both = save(kent, 'second', from('Kent', 3500, 'eating-out', { date: '2026-12-12' }));

	test('stays the same after a later transaction with an amount that has a rule', () => {
		const later = save(both, 'third', from('Kent', 10000, 'utilities', { date: '2026-12-20' }));
		expect(usual(later), 'without the rule').toBe('utilities');
		expect(usual(remember(later, rule(10000, 'utilities')))).toBe('eating-out');
	});

	test('is nothing when every amount has a rule', () => {
		expect(usual(remember(both, rule(10000, 'utilities'), rule(3500, 'eating-out')))).toBeNull();
	});

	test('counts every amount again while the category of the rule is archived', () => {
		const later = save(both, 'third', from('Kent', 10000, 'groceries', { date: '2026-12-20' }));
		const ruled = remember(later, rule(10000, 'utilities'));
		expect(usual(applyEdit(ruled, { kind: 'category', id: 'utilities', change: { archived: true } }))).toBe('groceries');
	});
});

describe('changing a rule by hand', () => {
	const ruled = remember(kent, rule(10000, 'utilities'), rule(3500, 'eating-out'));
	const change = (books: Books, before: Rule | null, after: Rule) => ruleEdits(before, after, []).reduce(applyEdit, books).rules;

	test('replaces the old one, even when the payee, amount, or direction is new', () => {
		expect(change(ruled, rule(10000, 'utilities'), rule(10000, 'groceries'))).toEqual([rule(10000, 'groceries'), rule(3500, 'eating-out')]);
		expect(change(ruled, rule(10000, 'utilities'), rule(12000, 'utilities', { payee: 'Kendra', type: 'spent' }))).toEqual([rule(3500, 'eating-out'), rule(12000, 'utilities', { payee: 'Kendra', type: 'spent' })]);
		expect(change(ruled, null, rule(500, 'groceries'))).toEqual([rule(10000, 'utilities'), rule(3500, 'eating-out'), rule(500, 'groceries')]);
	});

	test('leaves one rule when it becomes the same as another, and says which one goes', () => {
		const same = rule(3500, 'utilities', { payee: 'KENT' });
		expect(replacedBy(ruled, rule(10000, 'utilities'), same)).toEqual(rule(3500, 'eating-out'));
		expect(change(ruled, rule(10000, 'utilities'), same)).toEqual([same]);
		expect(replacedBy(ruled, null, same)).toEqual(rule(3500, 'eating-out'));
		expect(replacedBy(ruled, rule(3500, 'eating-out'), same)).toBeNull();
		expect(replacedBy(ruled, null, rule(500, 'groceries'))).toBeNull();
	});
});

describe("moving a month's transactions to a rule's category", () => {
	const later = { date: '2026-12-20', edited: '2999-01-01T00:00:00.000Z', note: 'Phone' };
	const books = [
		['later', from('KENT', 10000, 'unknown', later)],
		['first', from('Kent', 10000, 'utilities')],
		['there', from('Kent', 10000, 'groceries')],
		['other-amount', from('Kent', 3500, 'utilities')],
		['other-way', from('Kent', 10000, 'utilities', { type: 'spent' })],
		['other-payee', from('Kendra', 10000, 'utilities')],
		['november', from('Kent', 10000, 'utilities', { date: '2026-11-10' })],
	].reduce((before, [id, transaction]) => save(before, id as string, transaction as Transaction), sample);
	const after = rule(10000, 'groceries');

	test('finds only the ones that the rule covers and that are somewhere else', () => {
		expect(strayTransactions(books, after, '2026-12').map(([id]) => id)).toEqual(['first', 'later']);
		expect(strayTransactions(books, after, '2026-11').map(([id]) => id)).toEqual(['november']);
		expect(strayTransactions(books, after, '2027-01')).toEqual([]);
	});

	test('finds none while the category is archived, because the rule does nothing then', () => {
		expect(strayTransactions(applyEdit(books, { kind: 'category', id: 'groceries', change: { archived: true } }), after, '2026-12')).toEqual([]);
	});

	test('changes only their category, even when another device has a fast clock', () => {
		const moved = ruleEdits(null, after, strayTransactions(books, after, '2026-12')).reduce(applyEdit, books);
		const { first, later: last, ...others } = moved.months['2026-12']!.transactions;
		const { first: firstBefore, later: lastBefore, ...othersBefore } = books.months['2026-12']!.transactions;
		expect(first).toEqual({ ...firstBefore, line: 'groceries', edited: first!.edited });
		expect(last).toEqual({ ...lastBefore, line: 'groceries', edited: '2999-01-01T00:00:00.001Z' });
		expect(others).toEqual(othersBefore);
		expect(moved.months['2026-11']).toEqual(books.months['2026-11']);
		expect(moved.rules).toEqual([after]);
	});
});

describe('saved rules', () => {
	const one = remember(sample, rule(10000, 'utilities'));

	test('are one for each amount, payee, and direction, whatever the capital letters', () => {
		expect(remember(one, rule(10000, 'eating-out', { payee: 'KENT' })).rules).toEqual([rule(10000, 'eating-out', { payee: 'KENT' })]);
		expect(remember(one, rule(3500, 'utilities'), rule(10000, 'utilities', { type: 'spent' })).rules).toHaveLength(3);
	});

	test('are in a file that is there only once there is a rule, and that empties with the last one', () => {
		expect(changedFiles(null, sample)['rules.json']).toBeUndefined();
		expect(changedFiles(sample, one)).toEqual({ 'rules.json': `${JSON.stringify({ rules: [rule(10000, 'utilities')] }, null, 2)}\n` });
		expect(readBooks(changedFiles(null, one))).toEqual({ books: one });
		const none = applyEdit(one, { kind: 'delete-rule', rule: rule(10000, 'utilities') });
		expect(changedFiles(one, none)).toEqual({ 'rules.json': `${JSON.stringify({ rules: [] }, null, 2)}\n` });
		expect(readBooks({ ...changedFiles(null, one), ...changedFiles(one, none) })).toEqual({ books: sample });
	});

	test('go when their category is deleted', () => {
		const trip = remember(applyEdit(one, { kind: 'category', id: 'trip', change: { name: 'Trip', group: 'saving' } }), rule(3500, 'trip'));
		expect(applyEdit(trip, { kind: 'delete', id: 'trip' })).toEqual(one);
	});

	test('are named in the history', () => {
		const said = (edit: Edit) => describeEdits(sample, sample, [edit]);
		expect(said({ kind: 'rule', rule: rule(10000, 'utilities') })).toBe('Always put Kent $100.00 in Utilities');
		expect(said({ kind: 'delete-rule', rule: rule(10000, 'utilities') })).toBe('Delete the rule for Kent $100.00');
	});

	test('need a category that exists, and only one for each amount', () => {
		const check = (...rules: object[]) => checkFiles({ ...changedFiles(null, sample), 'rules.json': JSON.stringify({ rules }) }).map(describeIssue);
		expect(check(rule(10000, 'utilities'), rule(3500, 'utilities'))).toEqual([]);
		expect(check(rule(10000, 'gone'))).toEqual(['rules.json at rules.0.line: No category has the id "gone"']);
		expect(check(rule(10000, 'paycheck-1'))).toEqual(['rules.json at rules.0.line: No category has the id "paycheck-1"']);
		expect(check(rule(10000, 'utilities'), rule(10000, 'eating-out', { payee: 'kent' }))).toEqual(['rules.json at rules.1: Another rule is for the same amount from kent']);
	});
});
