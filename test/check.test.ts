import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkFiles } from '../src/check.ts';
import { changedFiles, describeIssue, readBooks } from '../src/files.ts';
import { sampleBooks } from '../src/sample.ts';

/** The sample's files after `change` edits them, and what the check says about them. */
function mistakesAfter(change: (data: any) => void): string[] {
	const files = changedFiles(null, sampleBooks('2026-12'));
	const data = { budget: JSON.parse(files['budget.json']!), december: JSON.parse(files['months/2026-12.json']!) };
	change(data);
	return checkFiles({ ...files, 'budget.json': JSON.stringify(data.budget), 'months/2026-12.json': JSON.stringify(data.december) }).map(describeIssue);
}

test('files read back as they were written', () => {
	const books = sampleBooks('2026-12');
	expect(readBooks(changedFiles(null, books))).toEqual({ books });
});

describe('mistakes', () => {
	test('a good budget has none', () => {
		expect(mistakesAfter(() => {})).toEqual([]);
	});

	test.each<[string, (data: any) => void, string]>([
		['dollars instead of cents', ({ december }) => (december.planned.rent = 1650.5), 'months/2026-12.json at planned.rent: Money is a whole number of the currency\'s smallest unit, such as 1250 for $12.50'],
		['a currency that does not exist', ({ budget }) => (budget.currency = 'euro'), "budget.json at currency: BudgetTree doesn't know this currency. A currency looks like EUR"],
		['a negative amount', ({ december }) => (december.transactions['2026-12-1'].amount = -500), 'months/2026-12.json at transactions.2026-12-1.amount: An amount is more than zero. The type says which way the money went'],
		['a date that does not exist', ({ december }) => (december.transactions['2026-12-1'].date = '2026-02-30'), 'months/2026-12.json at transactions.2026-12-1.date: A date looks like 2026-12-22'],
		['a date from another month', ({ december }) => (december.transactions['2026-12-1'].date = '2026-11-30'), "months/2026-12.json at transactions.2026-12-1.date: 2026-11-30 belongs in another month's file"],
		['a category that does not exist', ({ december }) => (december.transactions['2026-12-2'].line = 'rentt'), 'months/2026-12.json at transactions.2026-12-2.line: No income source or category has the id "rentt"'],
		['a plan for a category that does not exist', ({ december }) => (december.planned.boat = 100), 'months/2026-12.json at planned.boat: No income source or category has the id "boat"'],
		['money moved back from income', ({ december }) => (december.movedBack = { 'paycheck-1': 100 }), 'months/2026-12.json at movedBack.paycheck-1: No category has the id "paycheck-1"'],
		['spending from income', ({ december }) => (december.transactions['2026-12-2'].line = 'paycheck-1'), 'months/2026-12.json at transactions.2026-12-2.line: Money spent belongs to a category, and "paycheck-1" is an income source'],
		['one transaction in two months', ({ december }) => (december.transactions['2026-11-1'] = december.transactions['2026-12-1']), 'months/2026-12.json at transactions.2026-11-1: This transaction is in months/2026-11.json too'],
		['a category that takes the id of Unknown', ({ budget }) => budget.categories.push({ ...budget.categories[0], id: 'unknown' }), 'budget.json: The id "unknown" is only for transactions that have no category yet, so nothing in this file can use it'],
		['two categories with one id', ({ budget }) => budget.categories.push({ ...budget.categories[0], name: 'Offering' }), 'budget.json: More than one income source or category has the id "tithe"'],
		['a category in a missing group', ({ budget }) => (budget.categories[0].group = 'gone'), 'budget.json at categories.0.group: Tithe is in the group "gone", which doesn\'t exist'],
		['an unknown field', ({ december }) => (december.transactions['2026-12-1'].notes = 'bonus'), 'months/2026-12.json at transactions.2026-12-1.notes: BudgetTree doesn\'t have a field called "notes"'],
		['a missing field', ({ december }) => delete december.transactions['2026-12-1'].payee, 'months/2026-12.json at transactions.2026-12-1.payee: The field "payee" is missing'],
	])('%s', (_, change, message) => {
		expect(mistakesAfter(change)).toEqual([message]);
	});

	test('a transaction in Unknown is not one, but a plan for Unknown is', () => {
		expect(mistakesAfter(({ december }) => (december.transactions['2026-12-2'].line = 'unknown'))).toEqual([]);
		expect(mistakesAfter(({ december }) => (december.planned.unknown = 100))).toEqual(['months/2026-12.json at planned.unknown: No income source or category has the id "unknown"']);
	});

	test('a bank row that is recorded twice, or is in a file with the wrong name', () => {
		const row = { account: '1234', date: '2026-12-18', amount: -500, text: 'COFFEE' };
		const check = (path: string, ...rows: object[]) => checkFiles({ ...changedFiles(null, sampleBooks('2026-12')), [path]: JSON.stringify({ rows }) }).map(describeIssue);
		expect(check('bank/2026-12.json', row, { ...row, copy: 2 })).toEqual([]);
		expect(check('bank/2026-12.json', row, row, row)).toEqual(['bank/2026-12.json: The row "COFFEE" from 2026-12-18 is recorded twice. A second purchase that looks the same has "copy": 2']);
		expect(check('bank/december.json')).toEqual(['bank/december.json: BudgetTree skips this file. A monthly file is named like months/2026-12.json, bank/2026-12.json, or orders/2026-12.json']);
		expect(check('bank/2026-12.json', { ...row, copy: 1 })).toEqual(['bank/2026-12.json at rows.0.copy: The first row has no copy number, and the second is 2']);
	});

	test('two bank accounts with one id', () => {
		const check = (...accounts: object[]) => checkFiles({ ...changedFiles(null, sampleBooks('2026-12')), 'bank/accounts.json': JSON.stringify({ accounts }) }).map(describeIssue);
		expect(check({ id: 'a1', name: 'Checking' }, { id: 'b2', name: 'Card' })).toEqual([]);
		expect(check({ id: 'a1', name: 'Checking' }, { id: 'a1', name: 'Card' })).toEqual(['bank/accounts.json: More than one account has the id "a1"']);
	});

	test('every broken file is listed, not only the first', () => {
		const files = { 'budget.json': '{', 'months/2026-11.json': '{"planned":{}}', 'months/december.json': '{}' };
		expect(checkFiles(files).map((issue) => issue.file)).toEqual(['months/december.json', 'budget.json', 'months/2026-11.json']);
	});
});

test("the agent guide's examples are files the app accepts", () => {
	const [budget = '', month = '', bank = '', accounts = '', orders = '', rules = ''] = [...readFileSync('AGENTS.md', 'utf8').matchAll(/```json\n([\s\S]*?)```/g)].map(([, json]) => json);
	expect(checkFiles({ 'budget.json': budget, 'months/2026-12.json': month, 'bank/2026-12.json': bank, 'bank/accounts.json': accounts, 'orders/2026-12.json': orders, 'rules.json': rules })).toEqual([]);
	expect(checkFiles({ 'budget.json': budget, 'months/2026-11.json': month })).toHaveLength(1);
});
