import * as v from 'valibot';
import { Edit } from './edits.ts';
import { changedFiles } from './files.ts';
import { type OpenBudget, openBooks } from './session.ts';
import { SHELF, keysUnder } from './storage.ts';

/** An edit that isn't in the budget's home yet. */
export interface Waiting {
	/** Sorts after the id of every earlier edit on this device. */
	id: string;
	edit: Edit;
}

/** What a device keeps of a budget, so that it opens at once and no edit depends on the network. */
export interface Shelf {
	/** `saved` is null until the first `keepBudget`. */
	load(): Promise<{ saved: OpenBudget | null; waiting: Waiting[] }>;
	keepBudget(budget: OpenBudget): Promise<void>;
	keepEdit(waiting: Waiting): Promise<void>;
	dropEdits(ids: string[]): Promise<void>;
	/** Does the work while no other tab does its own. */
	alone(work: () => Promise<void>): Promise<void>;
	/** Calls the listener when another tab changes the shelf. Returns a function that stops it. */
	onChange(listener: () => void): () => void;
}

/*
    12/22/26 - JMH

    A copy holds only the files that the version which wrote it knew about,
    next to the newest commit. A later version that reads one more file would
    see that commit, fetch nothing, and then save that file without what is
    already in it. Raise this number when the app starts to read another
    file, so that every device fetches the budget once more.

    Reason: Never treat an older version's copy as complete.
*/
const COPY_FORMAT = 4;
const BudgetCopy = v.pipe(v.string(), v.parseJson(), v.object({ format: v.literal(COPY_FORMAT), head: v.nullable(v.string()), lacks: v.array(v.string()), files: v.record(v.string(), v.string()) }));
/** Long enough for a slow backup, and short enough that a tab the phone froze in the middle of one can't block the others. */
const LONGEST_TURN_MS = 60_000;
const StoredEdit = v.pipe(v.string(), v.parseJson(), Edit);

/*
    12/22/26 - JMH

    Each waiting edit has its own storage key. Tabs share one storage, so if
    the edits were a list under one key, a tab that writes its list would
    erase an edit that another tab just added.

    Storage can be full. What doesn't fit stays in memory until it is backed
    up, so it lasts as long as the page is open.

    Reason: Never lose an edit to another tab or to full storage.
*/

/** A shelf in this browser's storage for one repo's budget. Every tab shares it. */
export function browserShelf(repo: string): Shelf {
	const budgetKey = `${SHELF}${repo}:budget`;
	const editKey = `${SHELF}${repo}:edit:`;
	const overflow = new Map<string, string>();

	function write(key: string, text: string) {
		overflow.delete(key);
		try {
			localStorage.setItem(key, text);
		} catch {
			localStorage.removeItem(key);
			overflow.set(key, text);
		}
	}

	const read = (key: string) => overflow.get(key) ?? localStorage.getItem(key);

	function readBudget(): OpenBudget | null {
		const copy = v.safeParse(BudgetCopy, read(budgetKey));
		if (!copy.success) return null;
		try {
			const { head, lacks, files } = copy.output;
			return { books: openBooks(files), head, lacks };
		} catch {
			return null;
		}
	}

	return {
		async load() {
			const keys = [...new Set([...keysUnder(editKey), ...overflow.keys()])].filter((key) => key !== budgetKey).sort();
			const waiting = keys.flatMap((key) => {
				const edit = v.safeParse(StoredEdit, read(key));
				return edit.success ? [{ id: key.slice(editKey.length), edit: edit.output }] : [];
			});
			return { saved: readBudget(), waiting };
		},
		async keepBudget({ books, head, lacks }) {
			write(budgetKey, JSON.stringify({ format: COPY_FORMAT, head, lacks, files: changedFiles(null, books) }));
		},
		async keepEdit({ id, edit }) {
			write(editKey + id, JSON.stringify(edit));
		},
		async dropEdits(ids) {
			for (const id of ids) {
				overflow.delete(editKey + id);
				localStorage.removeItem(editKey + id);
			}
		},
		async alone(work) {
			if (!('locks' in navigator)) return work();
			const name = `${SHELF}${repo}`;
			let started = false;
			const start = () => {
				started = true;
				return work();
			};
			try {
				await navigator.locks.request(name, { signal: AbortSignal.timeout(LONGEST_TURN_MS) }, start);
			} catch (error) {
				if (started) throw error;
				await navigator.locks.request(name, { steal: true }, start);
			}
		},
		onChange(listener) {
			const heard = ({ key }: StorageEvent) => key?.startsWith(`${SHELF}${repo}:`) && listener();
			addEventListener('storage', heard);
			return () => removeEventListener('storage', heard);
		},
	};
}

/** A shelf that is gone when the page closes. */
export function memoryShelf(): Shelf {
	let saved: OpenBudget | null = null;
	let waiting: Waiting[] = [];
	return {
		load: async () => ({ saved, waiting }),
		keepBudget: async (budget) => void (saved = budget),
		keepEdit: async (edit) => void (waiting = [...waiting, edit]),
		dropEdits: async (ids) => void (waiting = waiting.filter(({ id }) => !ids.includes(id))),
		alone: (work) => work(),
		onChange: () => () => {},
	};
}
