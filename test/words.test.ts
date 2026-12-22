import { expect, test } from 'vitest';
import { addMonths, formatShort, parseMoney } from '../src/words.ts';

test.each([
	['250', 25000],
	['$1,250.50', 125050],
	['19.9', 1990],
	['.05', 5],
	['12.', 1200],
	['', 0],
	['1.999', null],
	['-5', null],
	['ten', null],
	['1.2.3', null],
])('typing %j means %j cents', (text, cents) => {
	expect(parseMoney(text)).toBe(cents);
});

test('whole dollars show without cents', () => {
	expect([340000, 125050, 5, -1300, 0].map(formatShort)).toEqual(['$3,400', '$1,250.50', '$0.05', '-$13', '$0']);
});

test('months count across a year end', () => {
	expect([addMonths('2026-12', 1), addMonths('2026-01', -1), addMonths('2026-12', 14)]).toEqual(['2027-01', '2025-12', '2028-02']);
});
