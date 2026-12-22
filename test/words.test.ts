import { expect, test } from 'vitest';
import { addMonths } from '../src/words.ts';

test('months count across a year end', () => {
	expect([addMonths('2026-12', 1), addMonths('2026-01', -1), addMonths('2026-12', 14)]).toEqual(['2027-01', '2025-12', '2028-02']);
});
