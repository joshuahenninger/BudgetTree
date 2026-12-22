import { DEFAULT_CURRENCY, decimalsOf } from './currency.ts';
import type { Amount } from './files.ts';
import { LOCALE } from './locale.ts';

/** Writes and reads amounts in one currency, the way one country does it. */
export interface Money {
	/** Such as "$1,250.00", "-13,00 €", or "¥1,250". */
	format(amount: Amount): string;
	/** Reads an amount someone typed, such as "1,250" or "19,99 €". An empty field is zero, and anything else is null. */
	parse(text: string): Amount | null;
	/** The ways someone might type the amount to search for it, one on each line. */
	searchable(amount: Amount): string;
}

const MOST_DIGITS = 12;

// Full-width digits become plain ones, and every kind of space becomes a plain space.
const tidy = (text: string) => text.normalize('NFKC').toLowerCase();

const withoutSpaces = (text: string) => tidy(text).replace(/[\s'’\u200B\u200E\u200F\u061C]/g, '');

function createMoney(currency: string, locale: string): Money {
	const decimals = decimalsOf(currency);
	const unit = 10 ** decimals;
	const digits = { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
	const inStyle = (currencyDisplay: 'narrowSymbol' | 'symbol' | 'code') => new Intl.NumberFormat(locale, { ...digits, style: 'currency', currency, currencyDisplay });
	const written = inStyle('narrowSymbol');
	const ungrouped = [locale, 'en'].map((each) => new Intl.NumberFormat(each, { ...digits, useGrouping: false }));

	const example = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2 }).formatToParts(1234567.89);
	const partOf = (type: string) => withoutSpaces(example.find((part) => part.type === type)?.value ?? '');
	const decimalMark = partOf('decimal');
	const groupMark = partOf('group');
	const symbols = (['narrowSymbol', 'symbol', 'code'] as const)
		.flatMap((display) => inStyle(display).formatToParts(0))
		.filter(({ type }) => type === 'currency')
		.map(({ value }) => withoutSpaces(value))
		.sort((a, b) => b.length - a.length);
	const localDigits = [...new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210)].reverse();

	/** Only plain digits, periods, and commas are left when the text is an amount. */
	function simplify(text: string): string {
		let plain = withoutSpaces(text);
		// Only at the ends, because Cape Verde writes 12$50.
		const symbol = symbols.find((each) => each && (plain.startsWith(each) || plain.endsWith(each)));
		if (symbol) plain = plain.startsWith(symbol) ? plain.slice(symbol.length) : plain.slice(0, -symbol.length);
		if (!/[.,]/.test(decimalMark)) plain = plain.replace(decimalMark, '.');
		if (!/[.,]/.test(groupMark)) plain = plain.replaceAll(groupMark, '');
		localDigits.forEach((digit, value) => (plain = plain.replaceAll(digit, String(value))));
		return plain;
	}

	function parse(text: string): Amount | null {
		const plain = simplify(text);
		const marks = plain.match(/[.,]/g) ?? [];
		const last = marks.at(-1) ?? '';
		const lastAt = last ? plain.lastIndexOf(last) : plain.length;
		// A phone's keypad can have a different decimal mark than the page, so "12.50" and "12,50" are both twelve and a half everywhere.
		const onlyGroups = marks.length > 1 ? marks.every((mark) => mark === last) : last === groupMark && plain.length - lastAt === 4;
		const end = onlyGroups ? plain.length : lastAt;
		const whole = plain.slice(0, end);
		const fraction = plain.slice(end + 1);
		if (!/^(\d*|\d{1,3}([.,])(\d{2,3}\2)*\d{3})$/.test(whole) || !/^\d*$/.test(fraction)) return null;
		const wholeDigits = whole.replace(/\D/g, '');
		if (wholeDigits.length > MOST_DIGITS || fraction.length > decimals) return null;
		return Number(wholeDigits) * unit + Number(fraction.padEnd(decimals, '0'));
	}

	return {
		format: (amount) => written.format(amount / unit),
		parse,
		searchable: (amount) => [written, ...ungrouped].map((each) => tidy(each.format(amount / unit))).join('\n'),
	};
}

const made = new Map<string, Money>();

/** Amounts in a budget's currency, written the way this device's country does it. */
export function moneyIn(currency: string = DEFAULT_CURRENCY, locale: string = LOCALE): Money {
	const key = `${currency} ${locale}`;
	const money = made.get(key) ?? createMoney(currency, locale);
	made.set(key, money);
	return money;
}
