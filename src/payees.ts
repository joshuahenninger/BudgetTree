import type { Books, Day, Transaction } from './files.ts';

export interface Payee {
	name: string;
	/** The income source or category it was last used with. */
	line: string;
}

const RECENT_DAYS = 90;

function daysBefore(day: Day, count: number): Day {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() - count);
	return date.toISOString().slice(0, 10);
}

/** Every payee used with this type, the most used in the last 90 days first, and then the last used. */
function rankPayees({ months }: Books, type: Transaction['type'], today: Day): Payee[] {
	const since = daysBefore(today, RECENT_DAYS);
	const found = new Map<string, Payee & { uses: number; last: string }>();
	for (const { transactions } of Object.values(months)) {
		for (const each of Object.values(transactions)) {
			if (each.type !== type) continue;
			const key = each.payee.toLowerCase();
			const before = found.get(key);
			const last = `${each.date} ${each.edited}`;
			const latest = before && before.last > last ? before : { name: each.payee, line: each.line, last };
			found.set(key, { ...latest, uses: (before?.uses ?? 0) + (each.date >= since ? 1 : 0) });
		}
	}
	return [...found.values()].sort((a, b) => b.uses - a.uses || b.last.localeCompare(a.last));
}

/**
 * Payees used before that match what is typed so far, most likely first.
 *
 * With nothing typed, these are only the ones used with this type. Typing also finds the rest, so
 * the first refund from a store finds the store.
 */
export function suggestPayees(books: Books, type: Transaction['type'], typed: string, today: Day): Payee[] {
	const wanted = typed.trim().toLowerCase();
	const same = rankPayees(books, type, today);
	if (!wanted) return same.map(({ name, line }) => ({ name, line }));
	const names = new Set(same.map(({ name }) => name.toLowerCase()));
	const others = rankPayees(books, type === 'spent' ? 'received' : 'spent', today).filter(({ name }) => !names.has(name.toLowerCase()));
	const matches = [...same, ...others].filter(({ name }) => name.toLowerCase().includes(wanted));
	const starts = ({ name }: Payee) => Number(name.toLowerCase().startsWith(wanted));
	return matches.sort((a, b) => starts(b) - starts(a)).map(({ name, line }) => ({ name, line }));
}
