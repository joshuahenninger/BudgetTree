import { afterEach, expect, test, vi } from 'vitest';
import type { Edit } from '../src/edits.ts';
import { changedFiles, openBooks } from '../src/files.ts';
import { BudgetKeeper } from '../src/keeper.ts';
import { sampleBooks } from '../src/sample.ts';
import { githubHome } from '../src/session.ts';
import { FakeGitHub } from './fakeGitHub.ts';

const plan = (line: string, amount: number): Edit => ({ kind: 'plan', month: '2026-12', line, amount });

function setUp() {
	const github = new FakeGitHub({ files: changedFiles(null, sampleBooks('2026-12')) });
	/** Called before each request reaches GitHub. */
	const hooks: { before?: (call: string) => void | Promise<void>; after?: (call: string) => void } = {};
	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		const call = `${init.method} ${url}`;
		await hooks.before?.(call);
		const response = await github.fetch(url, init);
		hooks.after?.(call);
		return response;
	});
	const home = githubHome({ repo: github.repo, branch: 'main', key: 'github_pat_test' });
	return {
		github,
		hooks,
		openDevice: async () => new BudgetKeeper(home, await home.open()),
		planned: () => openBooks(github.files).months['2026-12']!.planned,
	};
}

afterEach(() => vi.unstubAllGlobals());

test('an edit shows at once and is saved', async () => {
	const { openDevice, planned } = setUp();
	const phone = await openDevice();
	const saving = phone.edit(plan('groceries', 65000));
	expect(phone.getState()).toMatchObject({ saving: { kind: 'saving' }, books: { months: { '2026-12': { planned: { groceries: 65000 } } } } });
	await saving;
	expect(phone.getState().saving).toEqual({ kind: 'saved' });
	expect(planned().groceries).toBe(65000);
});

test('an edit made at any moment during a save is saved too', async () => {
	for (const moment of ['GET', 'POST', 'PATCH']) {
		const { openDevice, planned, hooks } = setUp();
		const phone = await openDevice();
		hooks.before = (call) => {
			if (!call.startsWith(moment)) return;
			delete hooks.before;
			void phone.edit(plan('rent', 170000));
		};
		await phone.edit(plan('groceries', 65000));
		expect(planned()).toMatchObject({ groceries: 65000, rent: 170000 });
		expect(phone.getState().books).toEqual((await openDevice()).getState().books);
	}
});

test('two devices planning at the same time both keep their changes', async () => {
	const { openDevice, planned } = setUp();
	const [phone, laptop] = [await openDevice(), await openDevice()];
	await Promise.all([phone.edit(plan('groceries', 65000)), laptop.edit(plan('rent', 170000)), phone.edit(plan('tithe', 53000)), laptop.edit(plan('utilities', 24000))]);
	expect(planned()).toMatchObject({ groceries: 65000, rent: 170000, tithe: 53000, utilities: 24000 });
	expect([phone, laptop].map((device) => device.getState().saving.kind)).toEqual(['saved', 'saved']);
});

test('edits made without a connection stay on screen and are saved by trying again', async () => {
	const { github, openDevice, planned } = setUp();
	const phone = await openDevice();
	github.outage = () => {
		throw new TypeError('Failed to fetch');
	};
	await phone.edit(plan('groceries', 65000));
	await phone.edit(plan('rent', 170000));
	expect(phone.getState()).toMatchObject({ saving: { kind: 'failed', problem: { kind: 'offline' } }, books: { months: { '2026-12': { planned: { groceries: 65000, rent: 170000 } } } } });
	github.outage = null;
	expect(planned()).toMatchObject({ groceries: 60000, rent: 165000 });
	await phone.save();
	expect(phone.getState().saving).toEqual({ kind: 'saved' });
	expect(planned()).toMatchObject({ groceries: 65000, rent: 170000 });
});

test('a save whose answer is lost is not saved twice', async () => {
	const { github, openDevice, planned, hooks } = setUp();
	const phone = await openDevice();
	hooks.after = (call) => {
		if (!call.startsWith('PATCH')) return;
		delete hooks.after;
		throw new TypeError('Connection lost');
	};
	await phone.edit(plan('groceries', 65000));
	expect(phone.getState().saving.kind).toBe('failed');
	await phone.save();
	expect(phone.getState().saving).toEqual({ kind: 'saved' });
	expect(planned().groceries).toBe(65000);
	expect(github.commitCount).toBe(2);
});

test('a budget that keeps changing elsewhere is reported as not saved', async () => {
	const { github, openDevice } = setUp();
	const phone = await openDevice();
	const real = github.fetch;
	vi.stubGlobal('fetch', (url: string, init: RequestInit) => (init.method === 'PATCH' ? Promise.resolve(new Response('{}', { status: 422 })) : real(url, init)));
	await phone.edit(plan('groceries', 65000));
	expect(phone.getState().saving).toMatchObject({ kind: 'failed', problem: { kind: 'changed-elsewhere' } });
});
