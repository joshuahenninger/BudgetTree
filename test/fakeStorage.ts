import { vi } from 'vitest';

/** Puts an empty browser storage in place. `full` makes it refuse to store anything, as a full one does. */
export function stubStorage() {
	const kept = new Map<string, string>();
	const storage = { full: false, kept };
	vi.stubGlobal('localStorage', {
		get length() {
			return kept.size;
		},
		key: (index: number) => [...kept.keys()][index] ?? null,
		getItem: (key: string) => kept.get(key) ?? null,
		setItem(key: string, value: string) {
			if (storage.full) throw new DOMException('Full', 'QuotaExceededError');
			kept.set(key, value);
		},
		removeItem: (key: string) => void kept.delete(key),
	});
	return storage;
}
