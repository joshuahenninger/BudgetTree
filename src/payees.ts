import { type Amount, type Books, type Day, type Transaction, UNKNOWN, ruleKey } from './files.ts';
import type { IncomeView } from './math.ts';
import { activeRules } from './rules.ts';

export interface Payee {
	name: string;
	/** The income source or category it was last used with, or null when it never had one. An amount with a rule doesn't count. */
	line: string | null;
}

const RECENT_DAYS = 90;

function daysBefore(day: Day, count: number): Day {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() - count);
	return date.toISOString().slice(0, 10);
}

/** Every payee used with this type, the most used in the last 90 days first, and then the last used. */
function rankPayees(books: Books, type: Transaction['type'], today: Day): Payee[] {
	const since = daysBefore(today, RECENT_DAYS);
	const rules = activeRules(books);
	const found = new Map<string, Payee & { uses: number; last: string; lastSorted: string }>();
	for (const { transactions } of Object.values(books.months)) {
		for (const each of Object.values(transactions)) {
			if (each.type !== type) continue;
			const key = each.payee.toLowerCase();
			const before = found.get(key) ?? { name: each.payee, line: null, uses: 0, last: '', lastSorted: '' };
			const last = `${each.date} ${each.edited}`;
			found.set(key, {
				...before,
				...(last >= before.last ? { name: each.payee, last } : {}),
				...(each.line !== UNKNOWN && !rules.has(ruleKey(each)) && last >= before.lastSorted ? { line: each.line, lastSorted: last } : {}),
				uses: before.uses + (each.date >= since ? 1 : 0),
			});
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

/**
 * The income source that a payee's money most likely belongs to, or null when none is waiting for it.
 *
 * It has nothing received yet, and it expects the amount closest to this one. The payee has paid into
 * it before. If there is none, it can be one that nobody has paid into, when it expects a similar
 * amount. That is how a new budget goes on to the second paycheck.
 */
export function likelyIncome({ months }: Books, payee: string, amount: Amount, income: IncomeView[]): string | null {
	const received = Object.values(months).flatMap(({ transactions }) => Object.values(transactions).filter(({ type }) => type === 'received'));
	const paidInto = (from: Transaction[]) => new Set(from.map(({ line }) => line));
	const used = paidInto(received);
	const own = paidInto(received.filter((each) => each.payee.toLowerCase() === payee.trim().toLowerCase()));
	const waiting = income.filter((source) => !source.received).sort((a, b) => Math.abs(a.planned - amount) - Math.abs(b.planned - amount));
	const next = waiting.find(({ id }) => own.has(id)) ?? waiting.find(({ id, planned }) => !used.has(id) && planned >= amount / 2);
	return next?.id ?? null;
}
