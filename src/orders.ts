// Reads Amazon's file of orders, and finds the items that each card charge paid for.
import * as v from 'valibot';
import type { FileProblem } from './bank.ts';
import { parseCsv } from './csv.ts';
import { DEFAULT_CURRENCY } from './currency.ts';
import { type Edit, editTime, findTransaction, newId } from './edits.ts';
import { type Amount, type Books, type Day, type Month, OrderItem, type Transaction, UNKNOWN, groupBy, orderItemKey } from './files.ts';
import type { Money } from './money.ts';

/** The columns that tell this file from a bank's. The file has others, such as addresses, and nothing reads those. */
const COLUMNS = ['order id', 'order status', 'ship date', 'product name', 'total amount', 'currency'];

/** A card is charged about when the items ship. */
export const MOST_DAYS_FROM_SHIPPING = 5;
/** With more items than this in an order, some of them add up to almost any amount by chance. */
const MOST_ITEMS_TO_COMBINE = 6;
const LONGEST_NOTE = 200;
const LONGEST_NAME = 60;
const DAY_MS = 86_400_000;

const totalOf = (items: { amount: Amount }[]) => items.reduce((sum, { amount }) => sum + amount, 0);

/**
 * Reads the Order History file from Amazon. Items that were cancelled, haven't shipped, cost
 * nothing, or were paid for in another currency aren't in the result.
 * @param money The budget's currency, written the American way.
 */
export function readOrderFile(text: string, money: Money, currency: string = DEFAULT_CURRENCY): OrderItem[] | FileProblem {
	const [header = [], ...body] = parseCsv(text);
	const columns = header.map((column) => column.trim().toLowerCase());
	if (!COLUMNS.every((column) => columns.includes(column))) return { problem: 'unknown-format' };

	const copies = new Map<string, number>();
	const items: OrderItem[] = [];
	for (const [index, fields] of body.entries()) {
		const get = (column: string) => fields[columns.indexOf(column)]?.trim() ?? '';
		const [date] = get('ship date').match(/^\d{4}-\d{2}-\d{2}/) ?? [];
		if (!date || get('currency') !== currency || /^cancell?ed$/i.test(get('order status'))) continue;
		const amount = money.parse(get('total amount'));
		if (amount === 0) continue;
		const item = v.safeParse(OrderItem, { order: get('order id'), date, amount, name: get('product name').replace(/\s+/g, ' ') });
		if (!item.success) return { problem: 'bad-row', number: index + 2 };
		const key = orderItemKey(item.output);
		const copy = (copies.get(key) ?? 0) + 1;
		copies.set(key, copy);
		items.push(copy > 1 ? { ...item.output, copy } : item.output);
	}
	return items;
}

/** The items that aren't saved yet and that a charge in the budget could be for. */
export function newItems({ months, orders }: Books, items: OrderItem[], now: Month): OrderItem[] {
	const start = Date.parse(`${Object.keys(months).sort()[0] ?? now}-01`) - MOST_DAYS_FROM_SHIPPING * DAY_MS;
	const saved = new Set(orders.map(orderItemKey));
	return items.filter((item) => Date.parse(item.date) >= start && !saved.has(orderItemKey(item)));
}

/** Money that a card paid to Amazon. */
export interface Charge {
	id: string;
	/** The bank's date. */
	date: Day;
	amount: Amount;
}

export const isAmazon = (bankText: string) => /\b(amazon|amzn)\b/i.test(bankText);

/** Every choice of one or more items. */
const combinations = (items: OrderItem[]) => Array.from({ length: 2 ** items.length - 1 }, (_, index) => items.filter((_, place) => (index + 1) & (1 << place)));

/** The items of one order that could be one charge, with the most likely groups first. */
function groupsIn(items: OrderItem[]): { group: OrderItem[]; rank: number }[] {
	const shipments = [...groupBy(items, ({ date }) => date).values()];
	const others = items.length > MOST_ITEMS_TO_COMBINE ? items.map((item) => [item]) : combinations(items);
	return [...[items, ...shipments].map((group) => ({ group, rank: 0 })), ...others.map((group) => ({ group, rank: 1 }))];
}

/**
 * Finds the items that each charge paid for, by charge id. They are from one order, they add up to
 * exactly the charge, and they shipped within a few days of it. A charge with no such items isn't in
 * the result, and no item is in it twice.
 */
export function matchItems(charges: Charge[], items: OrderItem[]): Map<string, OrderItem[]> {
	const open = items.filter(({ transaction }) => transaction === undefined);
	const groups = [...groupBy(open, ({ order }) => order).values()].flatMap(groupsIn).map((each) => ({ ...each, total: totalOf(each.group) }));
	const pairs = charges.flatMap(({ id, date, amount }) =>
		groups.flatMap(({ group, rank, total }) => {
			const days = Math.min(...group.map((item) => Math.abs(Date.parse(item.date) - Date.parse(date)) / DAY_MS));
			return total === amount && days <= MOST_DAYS_FROM_SHIPPING ? [{ id, group, rank, days }] : [];
		}),
	);
	pairs.sort((a, b) => a.rank - b.rank || a.days - b.days);
	const found = new Map<string, OrderItem[]>();
	const used = new Set<OrderItem>();
	for (const { id, group } of pairs) {
		if (found.has(id) || group.some((item) => used.has(item))) continue;
		found.set(id, group);
		for (const item of group) used.add(item);
	}
	return found;
}

/** The Amazon charges that no items were sorted for. One whose amount someone changed isn't the bank's charge anymore. */
export function openCharges(books: Books): Charge[] {
	const sorted = new Set(books.orders.map(({ transaction }) => transaction));
	return books.bank.flatMap(({ text, date, amount, transaction: id }) => {
		if (id === undefined || sorted.has(id) || !isAmazon(text)) return [];
		const transaction = findTransaction(books, id);
		return transaction?.type === 'spent' && transaction.amount === -amount ? [{ id, date, amount: -amount }] : [];
	});
}

/** A charge in the budget, with the items it paid for. */
export interface ChargeToSort {
	id: string;
	transaction: Transaction;
	items: OrderItem[];
}

/** The charges whose items are known and still need categories, newest first. It doesn't matter which file came first. */
export function chargesToSort(books: Books): ChargeToSort[] {
	return [...matchItems(openCharges(books), books.orders)]
		.map(([id, items]) => ({ id, items, transaction: findTransaction(books, id)! }))
		.sort((a, b) => b.transaction.date.localeCompare(a.transaction.date));
}

function cut(text: string, longest: number): string {
	if (text.length <= longest) return text;
	const start = text.slice(0, longest - 1);
	return `${start.slice(0, start.lastIndexOf(' ') > 0 ? start.lastIndexOf(' ') : undefined)}…`;
}

/** Such as "Desk Lamp" from "Desk Lamp, 40 Inches / Black, Dimmable (Pack of 2)". */
export function shortName(name: string): string {
	const [start = ''] = name.split(/,| [-–|(]|[([]/);
	return cut(start.trim().length > 2 ? start.trim() : name, LONGEST_NAME);
}

export const namesOf = (items: OrderItem[]) => items.map(({ name }) => shortName(name)).join(', ');

/**
 * The edit that gives each item of a charge its category. Items with the same category stay one
 * transaction. The charge's own transaction becomes the first of them, so the bank's row still points to it.
 * @param lines The category of each item, in the same order.
 */
export function itemizeEdit({ id: charge, transaction, items }: ChargeToSort, lines: string[], device: string): Extract<Edit, { kind: 'itemize' }> {
	const edit: Extract<Edit, { kind: 'itemize' }> = { kind: 'itemize', charge, items: [], transactions: {} };
	const parts = groupBy(items, (item) => lines[items.indexOf(item)] ?? UNKNOWN);
	for (const [line, part] of parts) {
		const isFirst = !edit.items.length;
		const id = isFirst ? charge : newId();
		const note = cut([transaction.note, namesOf(part)].filter(Boolean).join(': '), LONGEST_NOTE);
		edit.transactions[id] = { ...transaction, amount: totalOf(part), line, note, by: isFirst ? transaction.by : device, edited: editTime(transaction) };
		edit.items.push(...part.map((item) => ({ ...item, transaction: id })));
	}
	return edit;
}
