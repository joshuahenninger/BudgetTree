import * as v from 'valibot';

const CONNECTION = 'budgettree:connection';
const SAMPLE = 'budgettree:sample';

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

export async function forgetConnection(): Promise<void> {
	localStorage.removeItem(CONNECTION);
}

/** The visitor's changed copy of the sample, or null when they haven't changed it. */
export async function loadSample(): Promise<string | null> {
	return localStorage.getItem(SAMPLE);
}

export async function saveSample(text: string): Promise<void> {
	localStorage.setItem(SAMPLE, text);
}

export async function forgetSample(): Promise<void> {
	localStorage.removeItem(SAMPLE);
}
