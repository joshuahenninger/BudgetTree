import * as v from 'valibot';

const CONNECTION = 'budgettree:connection';
const SAMPLE = 'budgettree:sample';
/** Where each repo's shelf starts. */
export const SHELF = 'budgettree:shelf:';

const ConnectionSchema = v.object({
	repo: v.string(),
	branch: v.string(),
	key: v.string(),
	device: v.string(),
});

/** This device's link to a budget repo. */
export type Connection = v.InferOutput<typeof ConnectionSchema>;

/*
    12/22/26 - JMH

    Every function here is async although browser storage isn't. A phone's
    secure storage only has async calls, so callers already wait and won't
    change if this module's storage does.

    Reason: Keep the storage swappable without touching callers.
*/

/** Every stored key that starts with this, in order. */
export function keysUnder(start: string): string[] {
	return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index) ?? '')
		.filter((key) => key.startsWith(start))
		.sort();
}

/** The saved connection, or null while this device shows the sample. */
export async function loadConnection(): Promise<Connection | null> {
	const text = localStorage.getItem(CONNECTION);
	if (!text) return null;
	const result = v.safeParse(v.pipe(v.string(), v.parseJson(), ConnectionSchema), text);
	return result.success ? result.output : null;
}

/** Remembers the connection and drops the sample, which it replaces. */
export async function saveConnection(connection: Connection): Promise<void> {
	localStorage.setItem(CONNECTION, JSON.stringify(connection));
	localStorage.removeItem(SAMPLE);
}

/** Forgets the connection and everything this device keeps of the budget, changes that aren't on GitHub included. */
export async function forgetConnection(): Promise<void> {
	localStorage.removeItem(CONNECTION);
	for (const key of keysUnder(SHELF)) localStorage.removeItem(key);
}

/** Calls the listener when another tab connects or disconnects this device. */
export function onConnectionChange(listener: () => void): () => void {
	const heard = ({ key }: StorageEvent) => key === CONNECTION && listener();
	addEventListener('storage', heard);
	return () => removeEventListener('storage', heard);
}

const FilesSchema = v.record(v.string(), v.string());

/** The files of the visitor's changed sample, by path, or null when they haven't changed it. */
export async function loadSample(): Promise<Record<string, string> | null> {
	const text = localStorage.getItem(SAMPLE);
	if (!text) return null;
	const result = v.safeParse(v.pipe(v.string(), v.parseJson(), FilesSchema), text);
	return result.success ? result.output : null;
}

export async function saveSample(files: Record<string, string>): Promise<void> {
	localStorage.setItem(SAMPLE, JSON.stringify(files));
}

export async function forgetSample(): Promise<void> {
	localStorage.removeItem(SAMPLE);
}
