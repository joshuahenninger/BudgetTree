import { afterEach, expect, test, vi } from 'vitest';
import type { Edit } from '../src/edits.ts';
import { changedFiles } from '../src/files.ts';
import { BudgetKeeper } from '../src/keeper.ts';
import { sampleBooks } from '../src/sample.ts';
import { githubHome, openBooks } from '../src/session.ts';
import { type Shelf, memoryShelf } from '../src/shelf.ts';
import { FakeGitHub } from './fakeGitHub.ts';

const plan = (line: string, amount: number): Edit => ({ kind: 'plan', month: '2026-12', line, amount });
const spend = (id: string, date: string, amount: number, edited: string): Edit => ({
	kind: 'transaction',
	id,
	transaction: { type: 'spent', date, amount, line: 'groceries', payee: 'Corner Market', by: 'Laptop', edited },
});
const offline = () => {
	throw new TypeError('Failed to fetch');
};

function setUp() {
	const github = new FakeGitHub({ files: changedFiles(null, sampleBooks('2026-12')) });
	/** Called before and after each request reaches GitHub. */
	const hooks: { before?: (call: string) => void | Promise<void>; after?: (call: string) => void } = {};
	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		const call = `${init.method} ${url}`;
		await hooks.before?.(call);
		const response = await github.fetch(url, init);
		hooks.after?.(call);
		return response;
	});
	const home = githubHome({ repo: github.repo, branch: 'main', key: 'github_pat_test' });
	const month = (name: string) => openBooks(github.files).months[name]!;
	return {
		github,
		hooks,
		openDevice: (shelf: Shelf = memoryShelf()) => BudgetKeeper.open(home, shelf, 5_000),
		planned: () => month('2026-12').planned,
		transactions: (name: string) => month(name).transactions,
	};
}

const plannedOn = (device: BudgetKeeper) => device.getState().books.months['2026-12']!.planned;

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

test('edits show at once, and one backup follows five seconds after the last of them', async () => {
	const { github, openDevice, planned } = setUp();
	const phone = await openDevice();
	vi.useFakeTimers();
	phone.edit(plan('groceries', 65000));
	expect(plannedOn(phone).groceries).toBe(65000);
	await vi.advanceTimersByTimeAsync(4_000);
	phone.edit(plan('rent', 170000));
	await vi.advanceTimersByTimeAsync(4_900);
	expect(phone.getState()).toMatchObject({ waiting: 2, sync: { kind: 'idle' } });
	expect(github.commitCount).toBe(1);
	await vi.advanceTimersByTimeAsync(200);
	expect(phone.getState()).toMatchObject({ waiting: 0, sync: { kind: 'idle' } });
	expect(planned()).toMatchObject({ groceries: 65000, rent: 170000 });
	expect(github.commitCount).toBe(2);
});

test('an edit made at any moment during a backup is in the next one', async () => {
	for (const moment of ['GET', 'POST', 'PATCH']) {
		const { openDevice, planned, hooks } = setUp();
		const phone = await openDevice();
		vi.useFakeTimers();
		hooks.before = (call) => {
			if (!call.startsWith(moment)) return;
			delete hooks.before;
			phone.edit(plan('rent', 170000));
		};
		phone.edit(plan('groceries', 65000));
		await phone.sync();
		expect(planned()).toMatchObject({ groceries: 65000, rent: 165000 });
		expect(plannedOn(phone)).toMatchObject({ groceries: 65000, rent: 170000 });
		await vi.advanceTimersByTimeAsync(5_000);
		expect(planned()).toMatchObject({ groceries: 65000, rent: 170000 });
		expect(phone.getState().waiting).toBe(0);
		vi.useRealTimers();
	}
});

test('two devices that add to the same month at the same time keep every transaction', async () => {
	const { openDevice, transactions } = setUp();
	const [phone, laptop] = [await openDevice(), await openDevice()];
	const before = Object.keys(transactions('2026-12')).length;
	for (let count = 1; count <= 3; count++) {
		phone.edit(spend(`phone-${count}`, '2026-12-20', 1000, '2026-12-20T12:00:00.000Z'));
		laptop.edit(spend(`laptop-${count}`, '2026-12-20', 2000, '2026-12-20T12:00:00.000Z'));
		await Promise.all([phone.sync(), laptop.sync()]);
	}
	expect(Object.keys(transactions('2026-12'))).toHaveLength(before + 6);
	await Promise.all([phone.sync(), laptop.sync()]);
	expect(phone.getState().books).toEqual(laptop.getState().books);
});

test('when one device moves a transaction to another month while another changes it, one copy is left', async () => {
	const { openDevice, transactions } = setUp();
	const phone = await openDevice();
	phone.edit(spend('lunch', '2026-12-01', 1000, '2026-12-20T12:00:00.000Z'));
	await phone.sync();
	const laptop = await openDevice();
	phone.edit(spend('lunch', '2026-11-30', 1000, '2026-12-20T13:00:00.000Z'));
	laptop.edit(spend('lunch', '2026-12-01', 1200, '2026-12-20T14:00:00.000Z'));
	await phone.sync();
	await laptop.sync();
	expect(transactions('2026-11').lunch).toBeUndefined();
	expect(transactions('2026-12').lunch).toMatchObject({ amount: 1200 });
});

test('edits made offline survive closing the page, and reach GitHub when the next page opens', async () => {
	const { github, openDevice, planned } = setUp();
	const shelf = memoryShelf();
	const phone = await openDevice(shelf);
	github.outage = offline;
	phone.edit(plan('groceries', 65000));
	await phone.sync();
	expect(phone.getState()).toMatchObject({ waiting: 1, sync: { kind: 'failed', problem: { kind: 'offline' } } });

	const reopened = await openDevice(shelf);
	expect(plannedOn(reopened).groceries).toBe(65000);
	expect(planned().groceries).toBe(60000);
	github.outage = null;
	await reopened.sync();
	expect(planned().groceries).toBe(65000);
	expect(reopened.getState()).toMatchObject({ waiting: 0, sync: { kind: 'idle' } });

	github.outage = offline;
	expect(plannedOn(await openDevice(shelf)).groceries).toBe(65000);
});

test('an edit made during a slow backup does not wait for another edit', async () => {
	const { openDevice, planned, hooks } = setUp();
	const phone = await openDevice();
	vi.useFakeTimers();
	hooks.before = async (call) => {
		if (!call.startsWith('PATCH')) return;
		delete hooks.before;
		await new Promise((resolve) => setTimeout(resolve, 8_000));
	};
	phone.edit(plan('groceries', 65000));
	await vi.advanceTimersByTimeAsync(6_000);
	expect(phone.getState().sync.kind).toBe('running');
	phone.edit(plan('rent', 170000));
	await vi.advanceTimersByTimeAsync(20_000);
	expect(planned()).toMatchObject({ groceries: 65000, rent: 170000 });
	expect(phone.getState()).toMatchObject({ waiting: 0, sync: { kind: 'idle' } });
});

test('a backup that failed is tried again a minute later', async () => {
	const { github, openDevice, planned } = setUp();
	const phone = await openDevice();
	vi.useFakeTimers();
	github.outage = offline;
	phone.edit(plan('groceries', 65000));
	await vi.advanceTimersByTimeAsync(5_000);
	expect(phone.getState().sync.kind).toBe('failed');
	github.outage = null;
	await vi.advanceTimersByTimeAsync(60_000);
	expect(phone.getState()).toMatchObject({ waiting: 0, sync: { kind: 'idle' } });
	expect(planned().groceries).toBe(65000);
});

test('nothing is saved to a repo that was made public, and the edit goes out once it is private again', async () => {
	const { github, openDevice, planned } = setUp();
	const phone = await openDevice();
	vi.useFakeTimers();
	github.isPrivate = false;
	phone.edit(plan('groceries', 65000));
	await phone.sync();
	expect(phone.getState()).toMatchObject({ waiting: 1, sync: { kind: 'failed', problem: { kind: 'public-repo' } } });
	expect(github.commitCount).toBe(1);
	github.isPrivate = true;
	await vi.advanceTimersByTimeAsync(60_000);
	expect(phone.getState()).toMatchObject({ waiting: 0, sync: { kind: 'idle' } });
	expect(planned().groceries).toBe(65000);
});

test('coming back to the page takes in what another device saved', async () => {
	const { openDevice } = setUp();
	const [phone, laptop] = [await openDevice(), await openDevice()];
	laptop.edit(plan('groceries', 65000));
	await laptop.sync();
	expect(plannedOn(phone).groceries).toBe(60000);
	await phone.sync();
	expect(plannedOn(phone).groceries).toBe(65000);
});

test('a backup whose answer is lost is not saved twice', async () => {
	const { github, openDevice, planned, hooks } = setUp();
	const phone = await openDevice();
	hooks.after = (call) => {
		if (!call.startsWith('PATCH')) return;
		delete hooks.after;
		throw new TypeError('Connection lost');
	};
	phone.edit(plan('groceries', 65000));
	await phone.sync();
	expect(phone.getState()).toMatchObject({ waiting: 1, sync: { kind: 'failed' } });
	await phone.sync();
	expect(phone.getState()).toMatchObject({ waiting: 0, sync: { kind: 'idle' } });
	expect(planned().groceries).toBe(65000);
	expect(github.commitCount).toBe(2);
});

test('a budget that keeps changing elsewhere is reported, and the edit keeps waiting', async () => {
	const { github, openDevice } = setUp();
	const phone = await openDevice();
	const real = github.fetch;
	vi.stubGlobal('fetch', (url: string, init: RequestInit) => (init.method === 'PATCH' ? Promise.resolve(new Response('{}', { status: 422 })) : real(url, init)));
	phone.edit(plan('groceries', 65000));
	await phone.sync();
	expect(phone.getState()).toMatchObject({ waiting: 1, sync: { kind: 'failed', problem: { kind: 'changed-elsewhere' } } });
});
