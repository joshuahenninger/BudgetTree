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
		['two categories with one id', ({ budget }) => budget.categories.push({ ...budget.categories[0], name: 'Offering' }), 'budget.json: More than one income source or category has the id "tithe"'],
		['a category in a missing group', ({ budget }) => (budget.categories[0].group = 'gone'), 'budget.json at categories.0.group: Tithe is in the group "gone", which doesn\'t exist'],
		['an unknown field', ({ december }) => (december.transactions['2026-12-1'].notes = 'bonus'), 'months/2026-12.json at transactions.2026-12-1.notes: BudgetTree doesn\'t have a field called "notes"'],
		['a missing field', ({ december }) => delete december.transactions['2026-12-1'].payee, 'months/2026-12.json at transactions.2026-12-1.payee: The field "payee" is missing'],
	])('%s', (_, change, message) => {
		expect(mistakesAfter(change)).toEqual([message]);
	});

	test('every broken file is listed, not only the first', () => {
		const files = { 'budget.json': '{', 'months/2026-11.json': '{"planned":{}}', 'months/december.json': '{}' };
		expect(checkFiles(files).map((issue) => issue.file)).toEqual(['months/december.json', 'budget.json', 'months/2026-11.json']);
	});
});

test("the agent guide's examples are files the app accepts", () => {
	const [budget = '', month = ''] = [...readFileSync('AGENTS.md', 'utf8').matchAll(/```json\n([\s\S]*?)```/g)].map(([, json]) => json);
	expect(checkFiles({ 'budget.json': budget, 'months/2026-12.json': month })).toEqual([]);
	expect(checkFiles({ 'budget.json': budget, 'months/2026-11.json': month })).toHaveLength(1);
});
