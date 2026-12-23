// Reads the CSV file that chase.com makes of an account's activity.
import * as v from 'valibot';
import { parseCsv } from './csv.ts';
import { BankRow, type Day, bankRowKey } from './files.ts';
import type { Money } from './money.ts';

export interface FileRow {
	row: BankRow;
	/** The day of the purchase, which can be earlier than the day in the bank's row. */
	date: Day;
	/** True for a payment to the card, which only moves money between a person's own accounts. */
	payment: boolean;
}

export interface BankFile {
	/** The last four digits of the account. */
	account: string;
	rows: FileRow[];
	/** How many rows the bank hasn't posted. Those can still change, so they aren't in `rows`. */
	pending: number;
}

/** Why a file can't be used. `bad-row` counts rows from 1, with the column names as the first. */
export type FileProblem = { problem: 'not-chase' | 'no-account' } | { problem: 'bad-row'; number: number };

const MOST_DAYS_TO_POST = 14;
const DAY_MS = 86_400_000;

function readDate(text: string): Day {
	const [, month = '', day = '', year = ''] = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ?? [];
	return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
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
 * Reads a card's, checking account's, or savings account's file.
 * @param name The file's name, which is the only place Chase puts the account.
 * @param money The budget's currency, written the American way.
 */
export function readChase(name: string, text: string, money: Money): BankFile | FileProblem {
	const [header = [], ...body] = parseCsv(text);
	const columns = header.map((column) => column.trim().toLowerCase());
	const has = (...names: string[]) => names.every((each) => columns.includes(each));
	const isCard = has('transaction date', 'post date', 'description', 'amount');
	if (!isCard && !has('posting date', 'description', 'amount', 'balance')) return { problem: 'not-chase' };
	const account = name.match(/chase(\d{4})(?!\d)/i)?.[1];
	if (!account) return { problem: 'no-account' };

	const entries = body
		.map((fields, index) => ({ number: index + 2, get: (column: string) => fields[columns.indexOf(column)]?.trim() ?? '', isBlank: fields.every((field) => !field.trim()) }))
		.filter(({ isBlank }) => !isBlank);
	// A file can leave out every balance, so a missing one means something only beside others.
	const showsBalance = entries.some(({ get }) => get('balance'));
	const isPending = ({ get }: (typeof entries)[number]) => (isCard ? !get('post date') : showsBalance && !get('balance'));

	const posted = entries.filter((entry) => !isPending(entry));
	const copies = new Map<string, number>();
	const rows: FileRow[] = [];
	for (const { number, get } of posted) {
		const [, minus, digits = ''] = get('amount').match(/^([-+]?)(.+)$/) ?? [];
		const amount = digits ? money.parse(digits) : null;
		if (amount === 0) continue;
		const row = v.safeParse(BankRow, {
			account,
			date: readDate(get(isCard ? 'transaction date' : 'posting date')),
			amount: amount && minus === '-' ? -amount : amount,
			text: (get('description') || get('type')).replace(/\s+/g, ' '),
		});
		if (!row.success) return { problem: 'bad-row', number };
		const key = bankRowKey(row.output);
		const copy = (copies.get(key) ?? 0) + 1;
		copies.set(key, copy);
		rows.push({
			row: copy > 1 ? { ...row.output, copy } : row.output,
			date: isCard ? row.output.date : purchaseDate(row.output.text, row.output.date),
			payment: isCard && get('type').toLowerCase() === 'payment',
		});
	}
	return { account, rows, pending: entries.length - posted.length };
}
