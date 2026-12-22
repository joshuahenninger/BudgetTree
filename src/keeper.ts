import { type Edit, applyEdit, describeEdits } from './edits.ts';
import type { Books } from './files.ts';
import { type Problem, asProblem, needsNewKey } from './problem.ts';
import type { BudgetHome, OpenBudget } from './session.ts';
import type { Shelf, Waiting } from './shelf.ts';

export interface KeeperState {
	/** The budget with every edit in it, backed up or not. */
	books: Books;
	/** How many edits this device has that the budget's home doesn't. */
	waiting: number;
	sync: { kind: 'idle' } | { kind: 'running' } | { kind: 'failed'; problem: Problem };
}

const MOST_REFUSALS = 5;
const RETRY_MS = 60_000;

let editsMade = 0;
/** Sorts by when the edit was made. The counter orders edits made in the same millisecond. */
const waitingId = () => [Date.now(), ++editsMade].map((part) => String(part).padStart(14, '0')).join('-') + `-${crypto.randomUUID().slice(0, 8)}`;

/**
 * Holds an open budget. An edit shows at once, goes on this device's shelf, and is backed up to the
 * budget's home once no edit has followed it for `delay` milliseconds.
 *
 * Edits made during a backup wait for the next one. When the budget changed elsewhere, the waiting
 * edits are applied to the newer copy. After a failure, the keeper tries again by
 * itself unless it needs a new key.
 */
export class BudgetKeeper {
	private readonly home: BudgetHome;
	private readonly shelf: Shelf;
	private readonly delay: number;
	private readonly listeners = new Set<() => void>();
	private saved: OpenBudget;
	private waiting: Waiting[];
	private running: Promise<void> | null = null;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private state: KeeperState;

	private constructor(home: BudgetHome, shelf: Shelf, delay: number, saved: OpenBudget, waiting: Waiting[]) {
		this.home = home;
		this.shelf = shelf;
		this.delay = delay;
		this.saved = saved;
		this.waiting = waiting;
		this.state = { books: this.books(), waiting: waiting.length, sync: { kind: 'idle' } };
	}

	/**
	 * Opens the copy on the shelf without waiting for the network, or the one in the home when the shelf is empty.
	 * @throws {Problem} When the shelf is empty and the home can't be read.
	 */
	static async open(home: BudgetHome, shelf: Shelf, delay: number): Promise<BudgetKeeper> {
		const { saved, waiting } = await shelf.load();
		if (saved) return new BudgetKeeper(home, shelf, delay, saved, waiting);
		const opened = await home.open();
		await shelf.keepBudget(opened);
		return new BudgetKeeper(home, shelf, delay, opened, waiting);
	}

	readonly getState = () => this.state;

	readonly subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	};

	readonly edit = (edit: Edit): void => {
		const waiting = { id: waitingId(), edit };
		this.waiting = [...this.waiting, waiting];
		void this.shelf.keepEdit(waiting);
		this.show();
		this.syncIn(this.delay);
	};

	/** Backs up the waiting edits and takes in what changed elsewhere. Resolves when that is done or has failed. */
	readonly sync = (): Promise<void> => {
		clearTimeout(this.timer);
		this.running ??= this.run().finally(() => {
			this.running = null;
		});
		return this.running;
	};

	/** Takes in what every tab put on the shelf. */
	private readonly reload = async (): Promise<void> => {
		const { saved, waiting } = await this.shelf.load();
		if (saved) this.saved = saved;
		this.waiting = waiting;
		this.show();
	};

	/** Backs up now, and follows other tabs. Returns a function that stops both. The waiting edits stay on the shelf. */
	readonly start = () => {
		const stopFollowing = this.shelf.onChange(this.reload);
		void this.sync();
		return () => {
			stopFollowing();
			clearTimeout(this.timer);
		};
	};

	private syncIn(delay: number) {
		clearTimeout(this.timer);
		this.timer = setTimeout(this.sync, delay);
	}

	private async run() {
		this.show({ sync: { kind: 'running' } });
		try {
			await this.shelf.alone(async () => {
				await this.reload();
				await this.exchange();
			});
			this.show({ sync: { kind: 'idle' } });
			if (this.waiting.length) this.syncIn(this.delay);
		} catch (error) {
			const problem = asProblem(error);
			this.show({ sync: { kind: 'failed', problem } });
			if (!needsNewKey(problem)) this.syncIn(RETRY_MS);
		}
	}

	private async exchange() {
		for (let refusals = 1; ; refusals++) {
			try {
				return await (this.waiting.length ? this.send() : this.receive());
			} catch (error) {
				if (asProblem(error).kind !== 'changed-elsewhere' || refusals === MOST_REFUSALS) throw error;
				await this.receive();
			}
		}
	}

	private async receive() {
		const newest = await this.home.open(this.saved);
		if (newest === this.saved) return;
		await this.shelf.keepBudget(newest);
		this.saved = newest;
		this.show();
	}

	private async send() {
		const sending = this.waiting;
		const edits = sending.map(({ edit }) => edit);
		const before = this.saved.books;
		const after = edits.reduce(applyEdit, before);
		const saved = await this.home.save(this.saved, after, describeEdits(before, after, edits));
		// In this order, closing the page in between repeats edits instead of losing them.
		await this.shelf.keepBudget(saved);
		await this.shelf.dropEdits(sending.map(({ id }) => id));
		this.saved = saved;
		this.waiting = this.waiting.filter(({ id }) => !sending.some((sent) => sent.id === id));
		this.show();
	}

	private books(): Books {
		return this.waiting.reduce((books, { edit }) => applyEdit(books, edit), this.saved.books);
	}

	private show(change: Pick<Partial<KeeperState>, 'sync'> = {}) {
		this.state = { ...this.state, books: this.books(), waiting: this.waiting.length, ...change };
		for (const listener of this.listeners) listener();
	}
}
