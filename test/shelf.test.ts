import { afterEach, expect, test, vi } from 'vitest';
import type { Edit } from '../src/edits.ts';
import { sampleBooks } from '../src/sample.ts';
import { browserShelf } from '../src/shelf.ts';
import { forgetConnection, saveConnection } from '../src/storage.ts';
import { stubStorage } from './fakeStorage.ts';

const REPO = 'sam/budgettree-data';
const budget = { books: sampleBooks('2026-12'), head: 'abc', lacks: ['AGENTS.md'] };
const plan = (amount: number): Edit => ({ kind: 'plan', month: '2026-12', line: 'groceries', amount });

afterEach(() => vi.unstubAllGlobals());

test('a page that opens later finds the budget and the waiting edits, in order', async () => {
	stubStorage();
	const shelf = browserShelf(REPO);
	expect(await shelf.load()).toEqual({ saved: null, waiting: [] });
	await shelf.keepBudget(budget);
	await shelf.keepEdit({ id: '2', edit: plan(200) });
	await shelf.keepEdit({ id: '1', edit: plan(100) });
	expect(await browserShelf(REPO).load()).toEqual({
		saved: budget,
		waiting: [
			{ id: '1', edit: plan(100) },
			{ id: '2', edit: plan(200) },
		],
	});
	await shelf.dropEdits(['1']);
	expect((await browserShelf(REPO).load()).waiting).toEqual([{ id: '2', edit: plan(200) }]);
});

test("one repo's edits never reach another repo's budget", async () => {
	stubStorage();
	await browserShelf(REPO).keepEdit({ id: '1', edit: plan(100) });
	expect(await browserShelf('sam/budgettree').load()).toEqual({ saved: null, waiting: [] });
});

test('full storage keeps new edits in memory and still finds the old ones', async () => {
	const storage = stubStorage();
	const shelf = browserShelf(REPO);
	await shelf.keepEdit({ id: '1', edit: plan(100) });
	storage.full = true;
	await shelf.keepEdit({ id: '2', edit: plan(200) });
	await shelf.keepBudget(budget);
	expect(await shelf.load()).toEqual({
		saved: budget,
		waiting: [
			{ id: '1', edit: plan(100) },
			{ id: '2', edit: plan(200) },
		],
	});
	await shelf.dropEdits(['1', '2']);
	expect((await shelf.load()).waiting).toEqual([]);
});

test('a damaged copy of the budget is ignored and the waiting edits are kept', async () => {
	const { kept } = stubStorage();
	const shelf = browserShelf(REPO);
	await shelf.keepBudget(budget);
	await shelf.keepEdit({ id: '1', edit: plan(100) });
	for (const [key, text] of kept) if (key.endsWith(':budget')) kept.set(key, text.slice(0, 200));
	expect(await shelf.load()).toEqual({ saved: null, waiting: [{ id: '1', edit: plan(100) }] });
});

test("an older version's copy is ignored, because it can lack a file that this version reads", async () => {
	const { kept } = stubStorage();
	const shelf = browserShelf(REPO);
	await shelf.keepBudget(budget);
	expect((await shelf.load()).saved).toEqual(budget);
	for (const [key, text] of kept) kept.set(key, JSON.stringify({ ...JSON.parse(text), format: undefined }));
	expect((await shelf.load()).saved).toBeNull();
});

test('disconnecting leaves nothing of the budget on the device', async () => {
	const { kept } = stubStorage();
	await saveConnection({ repo: REPO, branch: 'main', key: 'github_pat_test', device: 'Phone' });
	await browserShelf(REPO).keepBudget(budget);
	await browserShelf(REPO).keepEdit({ id: '1', edit: plan(100) });
	expect(kept.size).toBe(3);
	await forgetConnection();
	expect(kept.size).toBe(0);
});
