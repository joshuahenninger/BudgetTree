import { type Edit, applyEdit, describeEdits } from './edits.ts';
import type { Books } from './files.ts';
import { type Problem, asProblem } from './problem.ts';
import type { BudgetHome, OpenBudget } from './session.ts';

export interface KeeperState {
	/** The budget with every edit in it, saved or not. */
	books: Books;
	saving: { kind: 'saved' } | { kind: 'saving' } | { kind: 'failed'; problem: Problem };
}

const MOST_REFUSALS = 5;

/**
 * Holds an open budget and saves edits to its home. An edit shows at once and saves in the background.
 *
 * Edits made during a save wait for the next one. When the budget changed elsewhere, the waiting edits
 * are applied to the newer copy. After a failure they stay here until `save` or the next edit.
 */
export class BudgetKeeper {
	private readonly home: BudgetHome;
	private readonly listeners = new Set<() => void>();
	private saved: OpenBudget;
	private waiting: Edit[] = [];
	private state: KeeperState;

	constructor(home: BudgetHome, opened: OpenBudget) {
		this.home = home;
		this.saved = opened;
		this.state = { books: opened.books, saving: { kind: 'saved' } };
	}

	readonly getState = () => this.state;

	readonly subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	};

	readonly edit = (edit: Edit): Promise<void> => {
		this.waiting.push(edit);
		this.set({ books: applyEdit(this.state.books, edit) });
		return this.save();
	};

	/** Saves the waiting edits, and resolves when they are saved or have failed. */
	readonly save = async (): Promise<void> => {
		if (this.state.saving.kind === 'saving') return;
		this.set({ saving: { kind: 'saving' } });
		try {
			let refusals = 0;
			while (this.waiting.length) {
				try {
					await this.send();
					refusals = 0;
				} catch (error) {
					if (asProblem(error).kind !== 'changed-elsewhere' || ++refusals === MOST_REFUSALS) throw error;
					this.saved = await this.home.open();
					this.set({ books: this.waiting.reduce(applyEdit, this.saved.books) });
				}
			}
			this.set({ saving: { kind: 'saved' } });
		} catch (error) {
			this.set({ saving: { kind: 'failed', problem: asProblem(error) } });
		}
	};

	private async send() {
		const sending = [...this.waiting];
		const before = this.saved.books;
		const after = sending.reduce(applyEdit, before);
		this.saved = await this.home.save(this.saved, after, describeEdits(before, after, sending));
		this.waiting = this.waiting.slice(sending.length);
	}

	private set(change: Partial<KeeperState>) {
		this.state = { ...this.state, ...change };
		for (const listener of this.listeners) listener();
	}
}
