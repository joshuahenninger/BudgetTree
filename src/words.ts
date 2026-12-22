import { type Day, type Month, monthOfDay } from './files.ts';
import { ENGLISH } from './locale.ts';

const DAY_NAME = new Intl.DateTimeFormat(ENGLISH, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const MONTH_NAME = new Intl.DateTimeFormat(ENGLISH, { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Such as "December 2026". */
export const monthName = (month: Month) => MONTH_NAME.format(new Date(`${month}-01T00:00:00Z`));

/** The month `count` months after this one, or before it when `count` is negative. */
export function addMonths(month: Month, count: number): Month {
	const date = new Date(`${month}-01T00:00:00Z`);
	date.setUTCMonth(date.getUTCMonth() + count);
	return date.toISOString().slice(0, 7);
}

/** The date it is where this device is. */
export function today(now = new Date()): Day {
	return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

/** The month it is where this device is. */
export const thisMonth = (): Month => monthOfDay(today());

/** Such as "Tuesday, December 22", or "Tuesday, 22 December" where the day comes first. */
export const dayName = (day: Day) => DAY_NAME.format(new Date(`${day}T00:00:00Z`));
