import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';

const CHECK = resolve('tools/privacy-check.mjs');
let repo: string;

beforeEach(() => {
	repo = mkdtempSync(join(tmpdir(), 'budgettree-privacy-'));
	execFileSync('git', ['init', '--quiet'], { cwd: repo });
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

function check(path: string) {
	const file = join(repo, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, '{}');
	execFileSync('git', ['add', '--', path], { cwd: repo, stdio: 'ignore' });
	const { status, stderr } = spawnSync(process.execPath, [CHECK, '--staged'], { cwd: repo, encoding: 'utf8' });
	return { status, stderr };
}

test.each(['budget.json', 'rules.json', 'months/2026-12.json', 'bank/2026-12.json', 'bank/accounts.json', 'orders/2026-12.json', 'my-budget/bank/2026-12.json', 'statement.csv', 'Chase1234_Activity.CSV'])('%s is kept out of the public repo', (path) => {
	expect(check(path)).toEqual({ status: 1, stderr: `Private data can't go in this public repo:\n  ${path}: budget data belongs in a private repo\n` });
});

test.each(['src/bank.ts', 'src/rules.ts', 'package.json', 'test/bank/2026-12.json', 'test/chase.csv'])('%s is allowed', (path) => {
	expect(check(path)).toEqual({ status: 0, stderr: '' });
});
