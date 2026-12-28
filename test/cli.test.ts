import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { changedFiles } from '../src/files.ts';
import { sampleBooks } from '../src/sample.ts';

let folder: string;

beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), 'budgettree-'));
	mkdirSync(join(folder, 'months'));
	for (const [path, text] of Object.entries(changedFiles(null, sampleBooks('2026-12')))) writeFileSync(join(folder, path), text);
});

afterEach(() => rmSync(folder, { recursive: true }));

function run(...args: string[]): { code: number; said: string } {
	try {
		return { code: 0, said: execFileSync(process.execPath, ['src/cli.ts', ...args, folder], { encoding: 'utf8', stdio: 'pipe' }).trim() };
	} catch (error) {
		const { status, stdout, stderr } = error as { status: number; stdout: string; stderr: string };
		return { code: status, said: `${stdout}${stderr}`.trim() };
	}
}

test('summary prints a month', () => {
	expect(run('summary', '2026-12')).toEqual({
		code: 0,
		said: `
December 2026
Left to budget: $0.00
Received: $3,400.00
Spent: $3,527.00

INCOME        Planned   Received
Paycheck 1  $1,700.00  $1,700.00
Paycheck 2  $1,700.00  $1,700.00

GIVING  Carried in  Planned    Spent   Left
Tithe        $0.00  $520.00  $520.00  $0.00

HOUSING    Carried in    Planned      Spent     Left
Rent            $0.00  $1,650.00  $1,650.00    $0.00
Utilities       $0.00    $230.00    $118.00  $112.00

FOOD        Carried in  Planned    Spent     Left
Groceries       $24.00  $600.00  $436.00  $188.00
Eating out       $0.00  $150.00  $163.00  -$13.00

SAVING UP    Carried in  Planned    Spent     Left
Christmas       $900.00  $100.00  $640.00  $360.00
Car repairs     $450.00  $150.00    $0.00  $600.00
`.trim(),
	});
});

test('summary shows what moved back to the budget', () => {
	const file = join(folder, 'months/2026-12.json');
	writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), movedBack: { christmas: 30000 } }));
	const { said } = run('summary', '2026-12');
	expect(said).toContain('Left to budget: $300.00');
	expect(said).toContain(`
SAVING UP    Carried in  Moved back  Planned    Spent     Left
Christmas       $900.00     $300.00  $100.00  $640.00   $60.00
Car repairs     $450.00              $150.00    $0.00  $600.00`);
});

test('summary counts what still needs a category', () => {
	const file = join(folder, 'months/2026-12.json');
	const december = JSON.parse(readFileSync(file, 'utf8'));
	december.transactions['2026-12-9'].line = 'unknown';
	writeFileSync(file, JSON.stringify(december));
	expect(run('summary', '2026-12').said).toMatch(/\n\nUnknown: -\$94\.00\. 1 transaction through this month needs a category\.$/);
	expect(run('validate').code).toBe(0);
});

test('summary says when a month has not started, and still shows what carries over', () => {
	const { said } = run('summary', '2027-01');
	expect(said).toMatch(/^January 2027\nLeft to budget: \$0\.00\nReceived: \$0\.00\nSpent: \$0\.00\n\nThis month hasn't been started/);
	expect(said).toMatch(/Car repairs +\$600\.00 +\$0\.00 +\$0\.00 +\$600\.00/);
	expect(said).toMatch(/Eating out +-\$13\.00 +\$0\.00 +\$0\.00 +-\$13\.00/);
});

test('summary carries nothing into a fresh start', () => {
	const file = join(folder, 'budget.json');
	writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), freshFrom: '2027-01' }));
	expect(run('summary', '2027-01').said).toMatch(/Eating out +\$0\.00 +\$0\.00 +\$0\.00 +\$0\.00/);
	expect(run('validate').code).toBe(0);
});

test('summary says when left to budget includes money from last month', () => {
	const file = join(folder, 'months/2026-11.json');
	const november = JSON.parse(readFileSync(file, 'utf8'));
	writeFileSync(file, JSON.stringify({ ...november, planned: { ...november.planned, rent: 160000 } }));
	expect(run('summary', '2026-12').said).toContain('Left to budget: $50.00, with $50.00 from last month\n');
});

test('summary shows what an income source counts for when it differs from the plan', () => {
	const file = join(folder, 'months/2026-12.json');
	const december = JSON.parse(readFileSync(file, 'utf8'));
	writeFileSync(file, JSON.stringify({ ...december, planned: { ...december.planned, 'paycheck-1': 160000 } }));
	const { said } = run('summary', '2026-12');
	expect(said).toContain('Left to budget: $0.00\n');
	expect(said).toContain(`
INCOME        Planned   Received    Counted
Paycheck 1  $1,600.00  $1,700.00  $1,700.00
Paycheck 2  $1,700.00  $1,700.00  $1,700.00`);
});

test('validate passes a good budget and fails a bad one', () => {
	expect(run('validate')).toEqual({ code: 0, said: 'No mistakes in 3 files.' });
	writeFileSync(join(folder, 'months', '2026-12.json'), '{ "planned": { "boat": 100 }, "transactions": {} }');
	expect(run('validate')).toEqual({ code: 1, said: 'months/2026-12.json at planned.boat: No income source or category has the id "boat"' });
	expect(run('summary', '2026-12').said).toMatch(/Warning: these numbers may be wrong\. validate finds 1 mistake in the files\.$/);
});

test('a folder without a budget gets a plain answer', () => {
	rmSync(join(folder, 'budget.json'));
	expect(run('validate')).toEqual({ code: 1, said: 'There is no budget.json here. Run this in your budget folder.' });
});
