// Reads the CSV files that banks make of an account's activity.
import * as v from 'valibot';
import { parseCsv } from './csv.ts';
import { type Amount, BankRow, type Day, bankLineKey } from './files.ts';
import type { Money } from './money.ts';

/** A bank row before anyone says which account it is from. */
const Line = v.omit(BankRow, ['account', 'transaction']);

export interface FileRow {
	row: v.InferOutput<typeof Line>;
	/** The day of the purchase, which can be earlier than the day in the bank's row. */
	date: Day;
	/** True for a payment to the card, which only moves money between a person's own accounts. */
	payment: boolean;
}

export interface BankFile {
	rows: FileRow[];
	/** How many rows the bank hasn't posted. Those can still change, so they aren't in `rows`. */
	pending: number;
}

/** Why a file can't be used. `bad-row` counts rows from 1, with the column names as the first. */
export type FileProblem = { problem: 'unknown-format' } | { problem: 'bad-row'; number: number };

/** The text in one of a row's columns, or nothing when the file doesn't have the column. */
type Get = (column: string) => string;

/** How one kind of file is written. Column names are in lowercase. */
interface Format {
	/** The columns that tell this kind of file from the others. */
	columns: string[];
	date: string;
	text: string;
	/** The column that is empty until the bank posts the row. */
	posted: string;
	/** Below zero when money left the account, and null when the row doesn't say. */
	amount: (get: Get, money: Money) => Amount | null;
	isPayment?: (get: Get) => boolean;
	/** True when a row's text can end with the day of the purchase. */
	datesInText?: boolean;
}

const unsigned = (text: string, money: Money) => (text ? money.parse(text) : null);

function signed(text: string, money: Money): Amount | null {
	const [, sign, digits = ''] = text.match(/^([-+]?)(.+)$/) ?? [];
	const amount = unsigned(digits, money);
	return amount && sign === '-' ? -amount : amount;
}

const moneyOut = (amount: Amount | null) => amount && -amount;

const FORMATS: Format[] = [
	{
		// A Chase card
		columns: ['transaction date', 'post date', 'description', 'amount'],
		date: 'transaction date',
		text: 'description',
		posted: 'post date',
		amount: (get, money) => signed(get('amount'), money),
		isPayment: (get) => get('type').toLowerCase() === 'payment',
	},
	{
		// Chase checking and savings
		columns: ['posting date', 'description', 'amount', 'balance'],
		date: 'posting date',
		text: 'description',
		posted: 'balance',
		amount: (get, money) => signed(get('amount'), money),
		datesInText: true,
	},
	{
		// A Capital One card
		columns: ['transaction date', 'posted date', 'description', 'debit', 'credit'],
		date: 'transaction date',
		text: 'description',
		posted: 'posted date',
		amount(get, money) {
			const [debit, credit] = [get('debit'), get('credit')];
			if (debit && credit) return null;
			return debit ? moneyOut(unsigned(debit, money)) : unsigned(credit, money);
		},
		// The category alone could also be a reward or another credit, which is money to budget.
		isPayment: (get) => /^payment/i.test(get('category')) && get('credit') !== '' && /\b(payment|pymt|pmt)\b/i.test(get('description')),
	},
	{
		// Capital One 360 checking and savings
		columns: ['transaction date', 'transaction description', 'transaction type', 'transaction amount', 'balance'],
		date: 'transaction date',
		text: 'transaction description',
		posted: 'balance',
		amount(get, money) {
			const amount = unsigned(get('transaction amount'), money);
			const type = get('transaction type').toLowerCase();
			return type === 'debit' ? moneyOut(amount) : type === 'credit' ? amount : null;
		},
	},
];

const MOST_DAYS_TO_POST = 14;
const DAY_MS = 86_400_000;

/** Reads "12/18/2026", "12/18/26", and "2026-12-18". Anything else gives a day that doesn't exist. */
function readDate(text: string): Day {
	if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
	const [, month = '', day = '', year = ''] = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/) ?? [];
	return `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** The day at the end of a debit card row's text, such as "CORNER MARKET 12/18", or the day it was posted. */
function purchaseDate(text: string, posted: Day): Day {
	const [, month, day] = text.match(/ (\d{2})\/(\d{2})$/) ?? [];
	const year = Number(posted.slice(0, 4));
	const recent = [year, year - 1]
		.map((each) => `${each}-${month}-${day}`)
		.find((date) => {
			const wait = Date.parse(posted) - Date.parse(date);
			return wait >= 0 && wait <= MOST_DAYS_TO_POST * DAY_MS;
		});
	return recent ?? posted;
}

/**
 * Reads a file from any bank and kind of account that has a format here.
 * @param money The budget's currency, written the American way.
 */
export function readBankFile(text: string, money: Money): BankFile | FileProblem {
	const [header = [], ...body] = parseCsv(text);
	const columns = header.map((column) => column.trim().toLowerCase());
	const format = FORMATS.find((each) => each.columns.every((column) => columns.includes(column)));
	if (!format) return { problem: 'unknown-format' };

	const entries = body
		.map((fields, index) => ({ number: index + 2, get: (column: string) => fields[columns.indexOf(column)]?.trim() ?? '', isBlank: fields.every((field) => !field.trim()) }))
		.filter(({ isBlank }) => !isBlank);
	// A file can leave out every balance, so a missing one means something only beside others.
	const showsPosted = format.posted !== 'balance' || entries.some(({ get }) => get('balance'));

	const posted = entries.filter(({ get }) => !showsPosted || get(format.posted));
	const copies = new Map<string, number>();
	const rows: FileRow[] = [];
	for (const { number, get } of posted) {
		const amount = format.amount(get, money);
		if (amount === 0) continue;
		const row = v.safeParse(Line, {
			date: readDate(get(format.date)),
			amount,
			text: (get(format.text) || get('type')).replace(/\s+/g, ' '),
		});
		if (!row.success) return { problem: 'bad-row', number };
		const key = bankLineKey(row.output);
		const copy = (copies.get(key) ?? 0) + 1;
		copies.set(key, copy);
		rows.push({
			row: copy > 1 ? { ...row.output, copy } : row.output,
			date: format.datesInText ? purchaseDate(row.output.text, row.output.date) : row.output.date,
			payment: format.isPayment?.(get) ?? false,
		});
	}
	return { rows, pending: entries.length - posted.length };
}
