import { afterEach, describe, expect, test, vi } from 'vitest';
import { applyEdit } from '../src/edits.ts';
import type { Books } from '../src/files.ts';
import { checkAccess } from '../src/github.ts';
import { githubHome, sampleHome } from '../src/session.ts';
import { forgetConnection, loadConnection, saveConnection } from '../src/storage.ts';
import { FakeGitHub } from './fakeGitHub.ts';
import { stubStorage } from './fakeStorage.ts';

const BUDGET = JSON.stringify({
	version: 1,
	income: [{ id: 'pay', name: 'Paychecks' }],
	groups: [{ id: 'food', name: 'Food' }],
	categories: [
		{ id: 'groc', name: 'Groceries', group: 'food' },
		{ id: 'out', name: 'Eating out', group: 'food' },
	],
});

function use(github: FakeGitHub) {
	vi.stubGlobal('fetch', github.fetch);
	return { repo: github.repo, key: 'github_pat_test' };
}

const names = ({ books }: { books: Books }) => books.budget.categories.map((category) => category.name);
const rename = (books: Books, id: string, name: string) => applyEdit(books, { kind: 'category', id, change: { name } });

afterEach(() => vi.unstubAllGlobals());

describe('connecting', () => {
	test('a brand-new repo gets a starter budget that the next device reads', async () => {
		const github = new FakeGitHub();
		const access = await checkAccess(use(github));
		const first = await githubHome(access).open();
		const second = await githubHome(access).open();
		expect(names(first)).toContain('Groceries');
		expect(second).toEqual(first);
		expect(Object.keys(github.files).sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'budget.json']);
	});

	test('a repo with only a readme gets a budget and keeps the readme', async () => {
		const github = new FakeGitHub({ files: { 'README.md': '# My budget' } });
		await githubHome(await checkAccess(use(github))).open();
		expect(Object.keys(github.files).sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'README.md', 'budget.json']);
		expect(github.files['README.md']).toBe('# My budget');
	});

	test('a repo that holds something else is refused and left alone', async () => {
		const github = new FakeGitHub({ files: { 'README.md': '', 'src/app.js': 'run()' } });
		const access = await checkAccess(use(github));
		await expect(githubHome(access).open()).rejects.toMatchObject({ kind: 'wrong-repo' });
		expect(Object.keys(github.files).sort()).toEqual(['README.md', 'src/app.js']);
	});

	test('a repo with no budget is left alone when the person said they have one', async () => {
		for (const files of [undefined, { 'README.md': '# Notes' }]) {
			const github = new FakeGitHub(files ? { files } : {});
			const access = await checkAccess(use(github));
			await expect(githubHome(access, false).open()).rejects.toMatchObject({ kind: 'wrong-repo', message: `There is no budget in ${github.repo}, so nothing was changed. Check that you chose the right repo.` });
			expect(github.files).toEqual(files ?? {});
		}
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET } });
		expect(names(await githubHome(await checkAccess(use(github)), false).open())).toEqual(['Groceries', 'Eating out']);
	});

	test('a public repo is refused', async () => {
		const github = new FakeGitHub({ isPrivate: false });
		await expect(checkAccess(use(github))).rejects.toMatchObject({ kind: 'public-repo' });
	});

	test('a key that can only read is refused before anything is entered', async () => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET }, keyCan: 'read' });
		await expect(checkAccess(use(github))).rejects.toMatchObject({ kind: 'read-only' });
	});

	test('a key that can only read is refused for an empty repo too', async () => {
		const access = await checkAccess(use(new FakeGitHub({ keyCan: 'read' })));
		await expect(githubHome(access).open()).rejects.toMatchObject({ kind: 'read-only' });
	});

	test('a key for some other repo is refused', async () => {
		await expect(checkAccess(use(new FakeGitHub({ keyCan: 'nothing' })))).rejects.toMatchObject({ kind: 'no-access' });
	});
});

describe('saving', () => {
	test('a change is on GitHub and nothing else in the budget moves', async () => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET, 'README.md': 'hi' } });
		const access = await checkAccess(use(github));
		const opened = await githubHome(access).open();
		await githubHome(access).save(opened, rename(opened.books, 'groc', 'Food at home 🥕'), 'Rename');
		expect(names(await githubHome(access).open())).toEqual(['Food at home 🥕', 'Eating out']);
		expect(github.files['README.md']).toBe('hi');
	});

	test("a save never overwrites another device's change", async () => {
		const access = await checkAccess(use(new FakeGitHub({ files: { 'budget.json': BUDGET } })));
		const phone = await githubHome(access).open();
		const laptop = await githubHome(access).open();
		await githubHome(access).save(laptop, rename(laptop.books, 'out', 'Restaurants'), 'Rename');
		await expect(githubHome(access).save(phone, rename(phone.books, 'groc', 'Food'), 'Rename')).rejects.toMatchObject({ kind: 'changed-elsewhere' });
		expect(names(await githubHome(access).open())).toEqual(['Groceries', 'Restaurants']);
	});
});

test("a save that this app couldn't open again is refused, and GitHub keeps the last good copy", async () => {
	const github = new FakeGitHub({ files: { 'budget.json': BUDGET } });
	const access = await checkAccess(use(github));
	const opened = await githubHome(access).open();
	await expect(githubHome(access).save(opened, rename(opened.books, 'groc', '  '), 'Rename')).rejects.toMatchObject({ kind: 'bad-file' });
	expect(github.files['budget.json']).toBe(BUDGET);
});

describe('the guide for AI agents', () => {
	test('goes into an older repo with the next change', async () => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET } });
		const home = githubHome(await checkAccess(use(github)));
		const opened = await home.open();
		expect(Object.keys(github.files)).toEqual(['budget.json']);
		await home.save(opened, rename(opened.books, 'groc', 'Food'), 'Rename');
		expect(github.files['CLAUDE.md']).toBe('@AGENTS.md\n');
		expect(github.files['AGENTS.md']).toMatch(/raw\.githubusercontent\.com\/joshuahenninger\/BudgetTree\/main\/AGENTS\.md/);
		expect(github.commitCount).toBe(2);
	});

	test("never replaces the household's own version", async () => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET, 'AGENTS.md': 'Ask Sam first.' } });
		const home = githubHome(await checkAccess(use(github)));
		const opened = await home.open();
		const saved = await home.save(opened, rename(opened.books, 'groc', 'Food'), 'Rename');
		await home.save(saved, rename(saved.books, 'groc', 'Food at home'), 'Rename');
		expect(github.files['AGENTS.md']).toBe('Ask Sam first.');
		expect(github.files['CLAUDE.md']).toBe('@AGENTS.md\n');
	});
});

describe('opening again', () => {
	test('asks GitHub only if the repo is private and what is newest when nothing changed', async () => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET } });
		const access = await checkAccess(use(github));
		const opened = await githubHome(access).open();
		const fetch = vi.fn(github.fetch);
		vi.stubGlobal('fetch', fetch);
		expect(await githubHome(access).open(opened)).toBe(opened);
		expect(fetch.mock.calls.map(([url]) => url)).toEqual([`https://api.github.com/repos/${github.repo}`, `https://api.github.com/repos/${github.repo}/git/ref/heads/main`]);
	});

	test('a repo that was made public is reported, even when nothing changed', async () => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET } });
		const home = githubHome(await checkAccess(use(github)));
		const opened = await home.open();
		github.isPrivate = false;
		await expect(home.open(opened)).rejects.toMatchObject({ kind: 'public-repo' });
	});

	test('a repo that lost its budget is reported, and no starter budget is put in it', async () => {
		const access = await checkAccess(use(new FakeGitHub({ files: { 'budget.json': BUDGET } })));
		const opened = await githubHome(access).open();
		const emptied = new FakeGitHub();
		use(emptied);
		await expect(githubHome(access).open(opened)).rejects.toMatchObject({ kind: 'no-access' });
		expect(emptied.files).toEqual({});
	});
});

describe('failures', () => {
	test.each([
		['an expired key', () => new Response('{}', { status: 401 }), 'bad-key'],
		['no signal', () => { throw new TypeError('Failed to fetch'); }, 'offline'],
		['too many calls', () => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }), 'busy'],
		['trouble at GitHub', () => new Response('oops', { status: 502 }), 'unexpected'],
	])('%s is reported as what it is', async (_, outage, kind) => {
		const github = new FakeGitHub({ files: { 'budget.json': BUDGET } });
		const access = await checkAccess(use(github));
		github.outage = outage;
		await expect(githubHome(access).open()).rejects.toMatchObject({ kind });
	});

	test.each([
		['broken JSON', '{ "version": 1,', /isn't valid JSON/],
		['a category without a name', BUDGET.replace('"name":"Groceries",', ''), /categories\.0\.name/],
		['a file from a newer version', BUDGET.replace('"version":1', '"version":2'), /version/],
	])('%s stops the budget from opening', async (_, text, message) => {
		const access = await checkAccess(use(new FakeGitHub({ files: { 'budget.json': text } })));
		await expect(githubHome(access).open()).rejects.toThrow(message);
	});
});

describe('the sample', () => {
	test('changes are kept in the browser and never sent anywhere', async () => {
		stubStorage();
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		const opened = await sampleHome.open();
		expect(names(opened)).toContain('Groceries');
		await sampleHome.save(opened, rename(opened.books, 'groceries', 'Food at home'), 'Rename');
		expect(names(await sampleHome.open())).toContain('Food at home');
		expect(fetch).not.toHaveBeenCalled();
	});

	test('connecting replaces it, and disconnecting brings back a fresh one', async () => {
		stubStorage();
		const fresh = await sampleHome.open();
		await sampleHome.save(fresh, rename(fresh.books, 'groceries', 'Food at home'), 'Rename');
		await saveConnection({ repo: 'sam/budgettree-data', branch: 'main', key: 'github_pat_test', device: 'Phone' });
		expect(await loadConnection()).toMatchObject({ repo: 'sam/budgettree-data', device: 'Phone' });
		await forgetConnection();
		expect(await loadConnection()).toBeNull();
		expect(await sampleHome.open()).toEqual(fresh);
	});
});
