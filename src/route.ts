// Which view the address asks for. The address holds it so that the browser's Back button works.
import { useSyncExternalStore } from 'react';

function onHashChange(listener: () => void) {
	addEventListener('hashchange', listener);
	return () => removeEventListener('hashchange', listener);
}

/** The part of the address from the #, or an empty string. */
export const useHash = () => useSyncExternalStore(onHashChange, () => location.hash);

/** Connects this device to a new budget, or gives it a new key. */
export const CONNECT = '#connect';
/** Connects this device to a budget that is already on GitHub. */
export const CONNECT_EXISTING = '#connect/existing';

/** Where the month's money went. */
export const SPENDING = '#spending';

const TRANSACTIONS = '#transactions';

/** The address of the transactions, for one category or income source or for all of them. */
export const transactionsHash = (line?: string) => (line === undefined ? TRANSACTIONS : `${TRANSACTIONS}/${encodeURIComponent(line)}`);

/** Reads an address made by `transactionsHash`. Null means it asks for another view. */
export function readTransactionsHash(hash: string): { line?: string } | null {
	const [view, line] = hash.split('/');
	if (view !== TRANSACTIONS) return null;
	try {
		return line ? { line: decodeURIComponent(line) } : {};
	} catch {
		return {};
	}
}
