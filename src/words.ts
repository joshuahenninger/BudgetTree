import type { Cents, Month } from './files.ts';

const DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const MONTH_NAME = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Such as "$1,250.00" or "-$13.00". */
export const formatMoney = (cents: Cents) => DOLLARS.format(cents / 100);

const SHORT_DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', trailingZeroDisplay: 'stripIfInteger' });

/** Such as "$1,250" or "-$13.50". */
export const formatShort = (cents: Cents) => SHORT_DOLLARS.format(cents / 100);

/** Reads an amount someone typed, such as "1,250" or "$19.99". An empty field is zero, and anything else is null. */
export function parseMoney(text: string): Cents | null {
	const match = text.replace(/[$,\s]/g, '').match(/^(\d{0,9})(?:\.(\d{0,2}))?$/);
	return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}

/** Such as "December 2026". */
export const monthName = (month: Month) => MONTH_NAME.format(new Date(`${month}-01T00:00:00Z`));

/** The month `count` months after this one, or before it when `count` is negative. */
export function addMonths(month: Month, count: number): Month {
	const date = new Date(`${month}-01T00:00:00Z`);
	date.setUTCMonth(date.getUTCMonth() + count);
	return date.toISOString().slice(0, 7);
}

/** The month it is where this device is. */
export function thisMonth(now = new Date()): Month {
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
