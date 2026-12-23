import { describe, expect, test } from 'vitest';
import { type BankFile, readBankFile } from '../src/bank.ts';
import { checkFiles } from '../src/check.ts';
import { type Edit, applyEdit, describeEdits, findTransaction } from '../src/edits.ts';
import { type Books, type OrderItem, type Transaction, changedFiles, describeIssue, readBooks } from '../src/files.ts';
import { moneyIn } from '../src/money.ts';
import { chargesToSort, itemizeEdit, newItems, readOrderFile, shortName } from '../src/orders.ts';
import { accountOf, importEdit, reviewFile } from '../src/review.ts';
import { sampleBooks } from '../src/sample.ts';

const TODAY = '2026-12-22';
const sample = sampleBooks('2026-12');
const USD = moneyIn('USD', 'en-US');

const HEADER = 'ASIN,Billing Address,Currency,Gift Message,Order Date,Order ID,Order Status,Product Name,Ship Date,Shipping Address,Total Amount,Total Discounts';
interface Order {
	id?: string;
	name: string;
	total: string;
	shipped?: string;
	status?: string;
	currency?: string;
}
const orderText = (orders: Order[]) =>
	[HEADER, ...orders.map(({ id = 'A1', name, total, shipped = '2026-12-10T10:00:00.000Z', status = 'Closed', currency = 'USD' }) => `B0,"1 Main St, Springfield",${currency},"Happy ""big"" day",2026-12-09T09:00:00Z,${id},${status},"${name}",${shipped},1 Main St,"${total}",'-1'`)].join('\r\n');
const read = (...orders: Order[]) => readOrderFile(orderText(orders), USD) as OrderItem[];

const importOrders = (books: Books, ...orders: Order[]) => applyEdit(books, { kind: 'orders', items: newItems(books, read(...orders), '2026-12') });

type Line = [day: string, text: string, amount: string];
const card = (lines: Line[]) =>
	readBankFile(['Transaction Date,Post Date,Description,Category,Type,Amount,Memo', ...lines.map(([day, text, amount]) => `12/${day}/2026,12/${day}/2026,${text},,Sale,${amount},`)].join('\n'), USD) as BankFile;
const reviewCard = (books: Books, ...lines: Line[]) => reviewFile(books, card(lines), 'card', TODAY).rows;
/** Imports the rows, with Unknown for each one that the app has no category for. */
function importCard(books: Books, ...lines: Line[]): Books {
	const rows = reviewCard(books, ...lines).map((row) => (row.choice ? row : { ...row, choice: { kind: 'add' as const, line: 'unknown' } }));
	return applyEdit(books, importEdit(books, rows, 'Laptop'));
}

const toSort = (books: Books) => chargesToSort(books).map(({ transaction, items }) => [transaction.amount, ...items.map(({ name }) => name)]);
const fromAmazon = (books: Books) =>
	Object.values(books.months)
		.flatMap(({ transactions }) => Object.values(transactions))
		.filter(({ payee }) => payee.startsWith('Amazon'))
		.map(({ amount, line, note }) => [amount, line, note]);

const AMAZON: Line = ['11', 'AMAZON MKTPL*1A2B3C4D5', '-42.50'];
const LEGO = { name: 'Lego Castle', total: '30.00' };
const SOAP = { name: 'Dish Soap', total: '12.50' };

test('every part of a split charge is from the account that was charged', () => {
	const imported = applyEdit(importCard(importOrders(sample, LEGO, SOAP), AMAZON), { kind: 'account', id: 'card', name: 'Visa' });
	const [charge] = chargesToSort(imported);
	const [lego, soap] = sample.budget.categories;
	const split = applyEdit(imported, itemizeEdit(charge!, [lego!.id, soap!.id], 'Laptop'));
	const parts = Object.values(split.months).flatMap(({ transactions }) => Object.entries(transactions)).filter(([, { payee }]) => payee.startsWith('Amazon'));
	expect(parts.map(([id, { amount }]) => [amount, accountOf(split, id)?.name])).toEqual([[3000, 'Visa'], [1250, 'Visa']]);
	const [typedIn] = Object.keys(sample.months['2026-12']!.transactions);
	expect(accountOf(split, typedIn!)).toBeNull();
});

describe("Amazon's file", () => {
	test('gives the name, total, ship date, and order number of each item, and nothing else', () => {
		expect(read({ name: 'Lamp,  tall', total: '1,020.5' })).toEqual([{ order: 'A1', date: '2026-12-10', amount: 102050, name: 'Lamp, tall' }]);
	});

	test('leaves out what was cancelled, has not shipped, was free, or is in another currency', () => {
		expect(read({ ...LEGO, status: 'Cancelled' }, { ...LEGO, shipped: 'Not Available' }, { ...LEGO, total: '0' }, { ...LEGO, currency: 'GBP' })).toEqual([]);
	});

	test('numbers two items that look the same', () => {
		expect(read(SOAP, SOAP).map(({ copy }) => copy)).toEqual([undefined, 2]);
	});

	test('is refused when a total is missing, or when it is another kind of file', () => {
		expect(readOrderFile(orderText([LEGO, { ...SOAP, total: 'soon' }]), USD)).toEqual({ problem: 'bad-row', number: 3 });
		expect(readOrderFile('Date,Total', USD)).toEqual({ problem: 'unknown-format' });
	});
});

describe('matching', () => {
	const matches = (lines: Line[], ...orders: Order[]) => toSort(importOrders(importCard(sample, ...lines), ...orders));

	test('is the same whichever file comes first', () => {
		const bankFirst = importOrders(importCard(sample, AMAZON), LEGO, SOAP);
		const amazonFirst = importCard(importOrders(sample, LEGO, SOAP), AMAZON);
		for (const books of [bankFirst, amazonFirst]) expect(toSort(books)).toEqual([[4250, 'Lego Castle', 'Dish Soap']]);
		expect(fromAmazon(amazonFirst)).toEqual([[4250, 'unknown', undefined]]);
	});

	test('finds each shipment of an order, and some of the items that shipped together', () => {
		const later = { shipped: '2026-12-14T10:00:00Z' };
		expect(matches([['10', 'AMAZON MKTPL*A', '-42.50'], ['14', 'Amazon.com*B', '-7.00']], LEGO, SOAP, { name: 'Pens', total: '7.00', ...later })).toEqual([[700, 'Pens'], [4250, 'Lego Castle', 'Dish Soap']]);
		expect(matches([['10', 'AMAZON MKTPL*A', '-30.00'], ['10', 'AMAZON MKTPL*B', '-19.50']], LEGO, SOAP, { name: 'Pens', total: '7.00' }).map((each) => each.slice(1)).sort()).toEqual([['Dish Soap', 'Pens'], ['Lego Castle']]);
	});

	test('uses each item once', () => {
		expect(matches([AMAZON, ['12', 'AMAZON MKTPL*C', '-42.50']], LEGO, SOAP)).toHaveLength(1);
	});

	test('needs one order, the exact amount, a close day, and a charge from Amazon', () => {
		expect(matches([AMAZON], LEGO, { ...SOAP, id: 'A2' })).toEqual([]);
		expect(matches([AMAZON], LEGO, { ...SOAP, total: '12.51' })).toEqual([]);
		expect(matches([['20', 'AMAZON MKTPL*D', '-42.50']], LEGO, SOAP)).toEqual([]);
		expect(matches([['11', 'CORNER MARKET', '-42.50']], LEGO, SOAP)).toEqual([]);
	});

	test('skips a charge whose amount someone changed, or that was deleted', () => {
		const books = importOrders(importCard(sample, AMAZON), LEGO, SOAP);
		const [{ id, transaction }] = chargesToSort(books) as [ReturnType<typeof chargesToSort>[number]];
		expect(toSort(applyEdit(books, { kind: 'transaction', id, transaction: { ...transaction, amount: 4000, edited: '2999-01-01T00:00:00.000Z' } }))).toEqual([]);
		expect(toSort(applyEdit(books, { kind: 'delete-transaction', id }))).toEqual([]);
	});
});

describe('items without a charge', () => {
	test('change no amount, and are not saved twice', () => {
		const books = importOrders(sample, LEGO, SOAP);
		expect(books.months).toEqual(sample.months);
		expect(newItems(books, read(LEGO, SOAP, SOAP), '2026-12')).toEqual([{ order: 'A1', date: '2026-12-10', amount: 1250, name: 'Dish Soap', copy: 2 }]);
	});

	test('from long before the budget started are not saved', () => {
		const shipped = (day: string) => ({ ...LEGO, shipped: `${day}T00:00:00Z` });
		expect(newItems(sample, read(shipped('2020-01-15'), shipped('2026-10-26'), shipped('2026-10-27')), '2026-12').map(({ date }) => date)).toEqual(['2026-10-27']);
	});
});

test('a row in a bank file shows what it paid for, and goes to Unknown until its items are sorted', () => {
	const taught = importCard(sample, ['02', 'AMAZON MKTPL*2B3C4D5E6', '-5.00']);
	const [id = ''] = taught.bank.map(({ transaction }) => transaction);
	const usual = applyEdit(taught, { kind: 'transaction', id, transaction: { ...findTransaction(taught, id)!, line: 'christmas', edited: '2999-01-01T00:00:00.000Z' } });
	const rows = reviewCard(importOrders(usual, LEGO, SOAP), AMAZON, ['11', 'AMAZON MKTPL*3C4D5E6F7', '-8.00']);
	expect(rows.map(({ items, choice }) => [items.length, choice])).toEqual([
		[2, { kind: 'add', line: 'unknown' }],
		[0, { kind: 'add', line: 'christmas' }],
	]);
});

describe('sorting a charge', () => {
	const books = importOrders(importCard(sample, AMAZON), LEGO, SOAP);
	const [charge] = chargesToSort(books) as [ReturnType<typeof chargesToSort>[number]];
	const sort = (...lines: string[]) => itemizeEdit(charge, lines, 'Phone');

	test('with one category keeps one transaction and notes the items', () => {
		const after = applyEdit(books, sort('christmas', 'christmas'));
		expect(fromAmazon(after)).toEqual([[4250, 'christmas', 'Lego Castle, Dish Soap']]);
		expect(toSort(after)).toEqual([]);
	});

	test('with two categories makes two transactions that add up to the charge', () => {
		const after = applyEdit(books, sort('christmas', 'groceries'));
		expect(fromAmazon(after)).toEqual([[3000, 'christmas', 'Lego Castle'], [1250, 'groceries', 'Dish Soap']]);
		expect(findTransaction(after, charge.id)?.amount).toBe(3000);
		expect(checkFiles(changedFiles(null, after))).toEqual([]);
		expect(readBooks(changedFiles(null, after))).toEqual({ books: after });
	});

	test('keeps a note that someone wrote', () => {
		const edit = itemizeEdit({ ...charge, transaction: { ...charge.transaction, note: 'For Sam' } }, ['christmas', 'christmas'], 'Phone');
		expect(edit.transactions[charge.id]?.note).toBe('For Sam: Lego Castle, Dish Soap');
	});

	test('on two devices at once happens one time', () => {
		const edits: Edit[] = [sort('christmas', 'groceries'), sort('groceries', 'christmas')];
		expect(edits.reduce(applyEdit, books)).toEqual(applyEdit(books, edits[0]!));
	});

	test('does nothing when the charge was changed or deleted on another device', () => {
		const change = (fields: Partial<Transaction>) => applyEdit(books, { kind: 'transaction', id: charge.id, transaction: { ...charge.transaction, ...fields } });
		for (const other of [change({ amount: 100, edited: charge.transaction.edited }), change({ note: 'Mine', edited: '2999-01-01T00:00:00.000Z' }), applyEdit(books, { kind: 'delete-transaction', id: charge.id })])
			expect(applyEdit(other, sort('christmas', 'groceries'))).toEqual(other);
	});

	test('is not undone by either file, and its parts are never taken for another purchase', () => {
		const after = applyEdit(books, sort('christmas', 'groceries'));
		expect(reviewCard(after, AMAZON)).toEqual([]);
		expect(newItems(after, read(LEGO, SOAP), '2026-12')).toEqual([]);
		expect(reviewCard(after, ['12', 'AMAZON MKTPL*E', '-12.50']).map(({ entered }) => entered)).toEqual([null]);
	});

	test('is described in the history', () => {
		const edit = sort('christmas', 'groceries');
		expect(describeEdits(books, applyEdit(books, edit), [edit])).toBe(`Sort ${charge.transaction.payee} $42.50`);
		expect(describeEdits(sample, books, [{ kind: 'orders', items: read(LEGO, SOAP) }])).toBe('Remember 2 Amazon items');
	});
});

test('an item that is recorded twice is a mistake', () => {
	const [item] = read(LEGO);
	const check = (...items: object[]) => checkFiles({ ...changedFiles(null, sample), 'orders/2026-12.json': JSON.stringify({ items }) }).map(describeIssue);
	expect(check(item!, { ...item, copy: 2 })).toEqual([]);
	expect(check(item!, item!)).toEqual(['orders/2026-12.json: The item "Lego Castle" from 2026-12-10 is recorded twice. A second one that looks the same has "copy": 2']);
});

test.each([
	['Desk Lamp, 40 Inches / Black (Pack of 2)', 'Desk Lamp'],
	['Rain Jacket with Hood | Blue', 'Rain Jacket with Hood'],
	['A4 - Paper', 'A4 - Paper'],
	['Extra Long Charging Cable For Every Phone And Tablet You Have Ever Owned', 'Extra Long Charging Cable For Every Phone And Tablet You…'],
])('%s is called %s', (name, short) => {
	expect(shortName(name)).toBe(short);
});
