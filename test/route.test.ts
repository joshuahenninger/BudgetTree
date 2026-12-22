import { expect, test } from 'vitest';
import { readTransactionsHash, transactionsHash } from '../src/route.ts';

test('an address keeps its category, even one with symbols in its id', () => {
	expect(transactionsHash('food/50% off')).toBe('#transactions/food%2F50%25%20off');
	expect(readTransactionsHash('#transactions/food%2F50%25%20off')).toEqual({ line: 'food/50% off' });
	expect(readTransactionsHash('#transactions')).toEqual({});
});

test('other addresses ask for other views, and a damaged one shows everything', () => {
	expect(readTransactionsHash('')).toBeNull();
	expect(readTransactionsHash('#connect')).toBeNull();
	expect(readTransactionsHash('#transactions/%E0%A4%A')).toEqual({});
});
