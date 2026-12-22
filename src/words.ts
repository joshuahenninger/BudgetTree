import { DEFAULT_CURRENCY } from './currency.ts';
import { type Day, type Month, monthOfDay } from './files.ts';
import { LANGUAGE } from './language.ts';
import { DATES } from './locale.ts';

const DAY_NAME = new Intl.DateTimeFormat(DATES, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const MONTH = { month: 'long', year: 'numeric', timeZone: 'UTC' } as const;
const MONTH_NAME = new Intl.DateTimeFormat(DATES, MONTH);
const CURRENCY_NAME = new Intl.DisplayNames(LANGUAGE, { type: 'currency' });

/** Such as "Euro (EUR)". */
export function currencyName(currency: string = DEFAULT_CURRENCY): string {
	const name = CURRENCY_NAME.of(currency) ?? currency;
	return `${name.charAt(0).toUpperCase()}${name.slice(1)} (${currency})`;
}

/** Such as "December 2026". */
export function monthName(month: Month, language?: string): string {
	const names = language ? new Intl.DateTimeFormat(language, MONTH) : MONTH_NAME;
	return names.format(new Date(`${month}-01T00:00:00Z`));
}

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
