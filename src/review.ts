// Decides what each row of a bank's file is, and turns the decisions into an edit. Fixed rules only.
import type { BankFile, FileRow } from './bank.ts';
import { type Edit, applyEdit, editTime, findTransaction, newId, putRule } from './edits.ts';
import { type Account, type BankRow, type Books, type Day, type Month, type OrderItem, type Rule, type Transaction, UNKNOWN, bankLineKey, bankRowKey, monthOfDay, ruleKey } from './files.ts';
import { viewMonth } from './math.ts';
import { isAmazon, matchItems, openCharges } from './orders.ts';
import { type Payee, likelyIncome, suggestPayees } from './payees.ts';
import { type Answer, type Question, activeRules, questionFor } from './rules.ts';

/** What to do with a row. */
export type Choice =
	| { kind: 'add'; line: string }
	/** It is the purchase that someone already entered. */
	| { kind: 'same'; id: string }
	| { kind: 'leave-out' };

interface Entered {
	id: string;
	transaction: Transaction;
	/** False when only the amount and the day match, which can be a coincidence. */
	samePayee: boolean;
}

export interface ReviewRow extends Omit<FileRow, 'row'> {
	row: BankRow;
	key: string;
	type: Transaction['type'];
	/** Where the rules put it. Changing the choice doesn't move it. */
	section: 'new' | 'entered' | 'left-out';
	payee: string;
	note: string;
	/** Null until someone decides. */
	choice: Choice | null;
	/** What someone entered that is, or may be, the same purchase. */
	entered: Entered | null;
	/** What an Amazon charge paid for, when an earlier file of orders has it. The items get their categories once the charge is in the budget. */
	items: OrderItem[];
	/** True when the rules knew what to do, so changing another row leaves this one alone. */
	settled: boolean;
	/** True when a person made the choice, and not the app. */
	chosen: boolean;
	/** True when an earlier import left it out, so leaving it out again saves nothing. */
	recorded: boolean;
}

export interface Review {
	rows: ReviewRow[];
	/** How many rows were imported before. */
	already: number;
	/** How many rows are from before the budget's first month. */
	early: number;
	/** The rules for exact amounts that a person made here. They are saved with the rows. */
	rules: Rule[];
}

/** A purchase can take this long to post, and people can enter it a few days late. */
const MOST_DAYS_APART = 5;
/** A tip or a fuel pump's hold can raise what someone entered by this much. */
const MOST_ADDED = 1.5;

const daysApart = (a: Day, b: Day) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

const wordsIn = (text: string) =>
	text
		.toUpperCase()
		.replace(/['’]/g, '')
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** Such as "CORNER MARKET 0412 AUSTIN" and "Corner Market". */
const mentions = (text: string, name: string) => ` ${wordsIn(text).join(' ')} `.includes(` ${wordsIn(name).join(' ')} `);

const isCheck = (text: string) => /^check #?\d+$/i.test(text);

/** The text without how the money moved, such as "Debit Card Purchase - " or "Deposit from ". */
const withoutMethod = (text: string) => text.replace(/^((debit|digital) card purchase - |(withdrawal|deposit) from )/i, '');

/**
 * The part of a bank's text that stays the same each time. Words with digits in them are store
 * numbers, dates, and order numbers. Every check is its own, because its payee isn't in the text.
 */
function shopOf(text: string): string {
	return isCheck(text) ? text.toUpperCase() : wordsIn(withoutMethod(text)).filter((word, index) => index === 0 || !/\d/.test(word)).join(' ');
}

/** A first guess at a payee's name, such as "Blue Door" from "SQ *BLUE DOOR 1234 AUSTIN TX". */
export function tidyName(text: string): string {
	if (isCheck(text)) return `${text.charAt(0).toUpperCase()}${text.slice(1).toLowerCase()}`;
	const words = withoutMethod(text)
		.replace(/^(sq|tst|sp|py|paypal)\s*\*\s*/i, '')
		.replace(/ (ppd|web|ccd|ctx|tel) id:.*$/i, '')
		.split(' ')
		.filter((word, index) => /\p{L}/u.test(word) && (index === 0 || !/\d/.test(word)))
		.map((word) => (word === word.toUpperCase() ? word.toLowerCase().replace(/(^|-)\p{L}/gu, (start) => start.toUpperCase()) : word));
	if (words.length > 1 && words.at(-1)!.length === 2) words.pop();
	return words.join(' ').slice(0, 80) || text.slice(0, 80);
}

/** What earlier imports taught, by type and shop. Null is a shop whose rows were all left out. */
function learnShops(books: Books): Map<string, Payee | null> {
	const { bank, months } = books;
	const rules = activeRules(books);
	const transactions: Record<string, Transaction> = Object.assign({}, ...Object.values(months).map((file) => file.transactions));
	const shops = new Map<string, Payee | null>();
	for (const { text, amount, transaction: id } of bank.toSorted((a, b) => a.date.localeCompare(b.date))) {
		const shop = `${amount < 0 ? 'spent' : 'received'} ${shopOf(text)}`;
		const transaction = id === undefined ? undefined : transactions[id];
		if (transaction) {
			const isUsual = transaction.line !== UNKNOWN && !rules.has(ruleKey(transaction));
			shops.set(shop, { name: transaction.payee, line: isUsual ? transaction.line : (shops.get(shop)?.line ?? null) });
		} else if (id === undefined && !shops.has(shop)) shops.set(shop, null);
	}
	return shops;
}

/** Pairs rows with what someone entered: the same payee first, and then the closest day. Each is used once. */
function pairUp(rows: ReviewRow[], entered: [string, Transaction][], fits: (row: ReviewRow, transaction: Transaction, samePayee: boolean) => boolean): Map<ReviewRow, Entered> {
	const pairs = rows.flatMap((row) =>
		entered.flatMap(([id, transaction]) => {
			const days = daysApart(row.date, transaction.date);
			if (row.type !== transaction.type || days > MOST_DAYS_APART) return [];
			const samePayee = row.payee.toLowerCase() === transaction.payee.toLowerCase() || mentions(row.row.text, transaction.payee);
			return fits(row, transaction, samePayee) ? [{ row, id, transaction, days, samePayee }] : [];
		}),
	);
	pairs.sort((a, b) => Number(b.samePayee) - Number(a.samePayee) || a.days - b.days);
	const found = new Map<ReviewRow, Entered>();
	const used = new Set<string>();
	for (const { row, id, transaction, samePayee } of pairs) {
		if (found.has(row) || used.has(id)) continue;
		found.set(row, { id, transaction, samePayee });
		used.add(id);
	}
	return found;
}

/** Gives each new row the category that its amount has a rule for, Unknown when its items get their own, or the one that its payee had last, and each paycheck the next income line that waits for one. */
function suggestLines(books: Books, rows: ReviewRow[], known: Map<string, Payee>, now: Month): ReviewRow[] {
	const active = (lines: { id: string; archived?: true }[]) => new Set(lines.filter((line) => !line.archived).map(({ id }) => id));
	const income = active(books.budget.income);
	const categories = active(books.budget.categories);
	const rules = activeRules(books);
	let soFar = books;
	return rows
		.toSorted((a, b) => a.date.localeCompare(b.date))
		.map((row) => {
			const last = rules.get(keyOf(row)) ?? (row.items.length ? UNKNOWN : known.get(row.key)?.line) ?? '';
			if (last === UNKNOWN) return { ...row, choice: { kind: 'add', line: UNKNOWN }, settled: true };
			if (categories.has(last)) return { ...row, choice: { kind: 'add', line: last }, settled: true };
			if (row.type === 'spent' || !income.has(last)) return row;
			const month = monthOfDay(row.date);
			soFar = applyEdit(soFar, { kind: 'start-month', month });
			const waiting = viewMonth(soFar, month, now).income.filter(({ archived }) => !archived);
			const line = likelyIncome(soFar, row.payee, row.row.amount, waiting);
			if (!line) return row;
			soFar = applyEdit(soFar, { kind: 'transaction', id: row.key, transaction: transactionFor(row, line, 'review') });
			return { ...row, choice: { kind: 'add', line }, settled: true };
		});
}

/** The `ruleKey` for a row. */
const keyOf = ({ type, payee, row }: ReviewRow) => ruleKey({ type, payee, amount: Math.abs(row.amount) });

function transactionFor({ type, date, row, payee, note }: ReviewRow, line: string, device: string): Transaction {
	return { type, date, amount: Math.abs(row.amount), line, payee: payee.trim(), ...(note.trim() ? { note: note.trim() } : {}), by: device, edited: editTime() };
}

/** Every account that files were imported from. One that nobody named goes by its id. */
export function accountsIn({ accounts, bank }: Books): Account[] {
	const named = new Set(accounts.map(({ id }) => id));
	const unnamed = [...new Set(bank.map(({ account }) => account))].filter((id) => !named.has(id));
	return [...accounts, ...unnamed.map((id) => ({ id, name: id }))];
}

/** The account that a transaction was imported from or matched in. Null when no bank file has it. */
export function accountOf(books: Books, id: string): Account | null {
	const accountsWith = (ids: Set<string | undefined>) => new Set(books.bank.filter(({ transaction }) => transaction !== undefined && ids.has(transaction)).map(({ account }) => account));
	let found = accountsWith(new Set([id]));
	if (!found.size) {
		// The bank's row points to only one part of a charge that was split, and all of them are from one order.
		const orders = new Set(books.orders.filter(({ transaction }) => transaction === id).map(({ order }) => order));
		found = accountsWith(new Set(books.orders.filter(({ order }) => orders.has(order)).map(({ transaction }) => transaction)));
	}
	const [only] = found;
	return found.size === 1 ? (accountsIn(books).find((account) => account.id === only) ?? null) : null;
}

/**
 * The account that already has the most rows from this file, or null when none has any. Files for
 * the same account often overlap, so this is most likely the account the file is from.
 */
export function likelyAccount({ bank }: Books, { rows }: BankFile): { id: string; rows: number } | null {
	const lines = new Set(rows.map(({ row }) => bankLineKey(row)));
	const counts = new Map<string, number>();
	for (const { account, ...line } of bank) if (lines.has(bankLineKey(line))) counts.set(account, (counts.get(account) ?? 0) + 1);
	const [most] = [...counts].sort(([, a], [, b]) => b - a);
	return most ? { id: most[0], rows: most[1] } : null;
}

/** Sorts the rows of a file into what is new, what someone already entered, and what to leave out. */
export function reviewFile(books: Books, file: BankFile, account: string, today: Day): Review {
	const rows = file.rows.map((each) => ({ ...each, row: { account, ...each.row } }));
	const firstMonth = Object.keys(books.months).sort()[0] ?? monthOfDay(today);
	const recorded = new Map(books.bank.map((row) => [bankRowKey(row), row]));
	const current = rows.filter(({ date }) => monthOfDay(date) >= firstMonth);
	const waiting = current.filter(({ row }) => !recorded.get(bankRowKey(row))?.transaction);

	const shops = learnShops(books);
	const payees = { spent: suggestPayees(books, 'spent', '', today), received: suggestPayees(books, 'received', '', today) };
	const known = new Map<string, Payee>();
	const all = waiting.map((each): ReviewRow => {
		const type = each.row.amount < 0 ? 'spent' : 'received';
		const other = type === 'spent' ? 'received' : 'spent';
		const shop = shopOf(each.row.text);
		const named = [...payees[type], ...payees[other]].filter(({ name }) => mentions(each.row.text, name)).sort((a, b) => b.name.length - a.name.length);
		const payee = shops.get(`${type} ${shop}`) ?? shops.get(`${other} ${shop}`) ?? named[0];
		const before = recorded.has(bankRowKey(each.row));
		const leaveOut = each.payment || before;
		const row: ReviewRow = {
			...each,
			key: bankRowKey(each.row),
			type,
			section: leaveOut ? 'left-out' : 'new',
			payee: payee?.name ?? tidyName(each.row.text),
			note: '',
			choice: leaveOut ? { kind: 'leave-out' } : null,
			entered: null,
			items: [],
			settled: leaveOut,
			chosen: false,
			recorded: before,
		};
		if (payee) known.set(row.key, payee);
		return row;
	});

	const linked = new Set([...books.bank, ...books.orders].map(({ transaction }) => transaction));
	const entered = Object.values(books.months).flatMap(({ transactions }) => Object.entries(transactions).filter(([id]) => !linked.has(id)));
	const open = all.filter(({ section }) => section === 'new');
	const same = pairUp(open, entered, (row, { amount }) => amount === Math.abs(row.row.amount));
	const sameIds = new Set([...same.values()].map(({ id }) => id));
	const unmatched = open.filter((row) => !same.has(row));
	const raised = pairUp(
		unmatched.filter(({ type }) => type === 'spent'),
		entered.filter(([id]) => !sameIds.has(id)),
		(row, { amount }, samePayee) => samePayee && amount < -row.row.amount && -row.row.amount <= amount * MOST_ADDED,
	);
	const learnedOut = unmatched.filter((row) => !raised.has(row) && shops.get(`${row.type} ${shopOf(row.row.text)}`) === null);
	const fresh = unmatched.filter((row) => !raised.has(row) && !learnedOut.includes(row));
	const charges = fresh.filter(({ type, row }) => type === 'spent' && isAmazon(row.text)).map(({ key, row }) => ({ id: key, date: row.date, amount: -row.amount }));
	const bought = matchItems([...openCharges(books), ...charges], books.orders);

	return {
		rows: [
			...suggestLines(books, fresh.map((row) => ({ ...row, items: bought.get(row.key) ?? [] })), known, monthOfDay(today)),
			...[...raised].map(([row, entered]) => ({ ...row, entered, settled: true })),
			...[...same].map(([row, entered]): ReviewRow => ({ ...row, section: entered.samePayee ? 'entered' : 'new', entered, choice: { kind: 'same', id: entered.id }, settled: true })),
			...learnedOut.map((row): ReviewRow => ({ ...row, section: 'left-out', choice: { kind: 'leave-out' }, settled: true })),
			...all.filter(({ section }) => section === 'left-out'),
		].sort((a, b) => b.date.localeCompare(a.date)),
		already: current.length - waiting.length,
		early: rows.length - current.length,
		rules: [],
	};
}

export type RowChange = Partial<Pick<ReviewRow, 'payee' | 'note' | 'choice'>>;

const isSameShop = (a: ReviewRow, b: ReviewRow) => a.type === b.type && shopOf(a.row.text) === shopOf(b.row.text);

/**
 * The rows after someone changes one. Other rows from that shop take the same name, and the same
 * category too, when the rules didn't know what to do with them. A note is only for one row, and so
 * is a line in `own`, such as a paycheck's.
 */
export function changeRow(rows: ReviewRow[], key: string, change: RowChange, own: Set<string>): ReviewRow[] {
	const changed = rows.find((row) => row.key === key);
	if (!changed) return rows;
	const { payee, choice } = change;
	const shared = { ...(payee === undefined ? {} : { payee }), ...(choice?.kind === 'add' && !own.has(choice.line) ? { choice } : {}) };
	return rows.map((row) => {
		if (row === changed) return { ...row, ...change, settled: row.settled || payee !== undefined || choice !== undefined, chosen: row.chosen || choice !== undefined };
		return !row.settled && isSameShop(row, changed) ? { ...row, ...shared } : row;
	});
}

/** The budget as it will be after the import, with only what a person decided. */
function draft(books: Books, { rows, rules }: Pick<Review, 'rows' | 'rules'>): Books {
	return rows.toReversed().reduce(
		(before, row) => (row.chosen && row.choice?.kind === 'add' && row.payee.trim() ? applyEdit(before, { kind: 'transaction', id: row.key, transaction: transactionFor(row, row.choice.line, 'review') }) : before),
		{ ...books, rules: rules.reduce(putRule, books.rules) },
	);
}

/** The question to ask before a row gets this choice, or null when there is nothing to ask. */
export function questionAbout(books: Books, review: Review, key: string, choice: Choice): Question | null {
	const row = review.rows.find((each) => each.key === key);
	if (!row?.payee.trim() || choice.kind !== 'add' || (row.choice?.kind === 'add' && row.choice.line === choice.line)) return null;
	return questionFor(draft(books, review), key, transactionFor(row, choice.line, 'review'));
}

/**
 * The review after someone changes a row and answers the question about it, if there was one. With
 * new rules, the rows from that shop that nobody chose a category for get theirs again.
 */
export function changeReview(books: Books, review: Review, key: string, change: RowChange, answer: Answer | null = null): Review {
	const changed = review.rows.find((row) => row.key === key);
	if (!changed) return review;
	const { payee, choice } = change;
	const own = new Set(books.budget.income.map(({ id }) => id));
	// An amount with a rule says nothing about the shop's other amounts.
	if (choice?.kind === 'add' && activeRules(draft(books, review)).has(keyOf(changed))) own.add(choice.line);
	const rows = changeRow(review.rows, key, change, own);

	// A rule from this review follows its payee to a new name, once no row has the old one.
	const hadName = (each: Pick<Rule, 'type' | 'payee'>) => each.type === changed.type && each.payee.toLowerCase() === changed.payee.toLowerCase();
	const renamed = payee === undefined || rows.some(hadName) ? review.rules : review.rules.map((rule) => (hadName(rule) ? { ...rule, payee } : rule));
	if (!answer) return { ...review, rows, rules: renamed };

	const rules = answer.rules.reduce(putRule, renamed);
	const ruled = activeRules(draft(books, { rows, rules }));
	const refilled = rows.map((row): ReviewRow => {
		if (row.chosen || row.entered || (row.choice && row.choice.kind !== 'add') || !isSameShop(row, changed)) return row;
		const always = ruled.get(keyOf(row));
		const line = always ?? answer.others;
		if (line) return { ...row, choice: { kind: 'add', line }, settled: row.settled || always !== undefined };
		return row.choice?.line === UNKNOWN ? row : { ...row, choice: null, settled: false };
	});
	return { ...review, rows: refilled, rules };
}

/**
 * True when the row only lacks a category. One that may be a purchase someone already entered
 * lacks an answer to that instead, and adding it without one could count the purchase twice.
 */
export const lacksCategory = ({ choice, entered }: ReviewRow) => choice === null && entered === null;

/**
 * The rows with every one that lacks a category in Unknown. They stay unsettled, so choosing a
 * category for one of them still fills in the others from that shop.
 */
export const restToUnknown = (rows: ReviewRow[]): ReviewRow[] => rows.map((row) => (lacksCategory(row) ? { ...row, choice: { kind: 'add', line: UNKNOWN } } : row));

/** True while the row needs a choice or a name from a person. */
export const isUndecided = ({ choice, payee }: ReviewRow) => choice === null || (choice.kind === 'add' && !payee.trim());

/** True when the row has something to save. */
export const isReady = (row: ReviewRow) => !isUndecided(row) && !(row.recorded && row.choice?.kind === 'leave-out');

/** The edit that saves every row that is ready. Nothing about the undecided ones is saved, so the next import asks again. */
export function importEdit(books: Books, rows: ReviewRow[], device: string): Extract<Edit, { kind: 'import' }> {
	const edit: Extract<Edit, { kind: 'import' }> = { kind: 'import', rows: [], transactions: {} };
	for (const each of rows.filter(isReady).toSorted((a, b) => a.date.localeCompare(b.date))) {
		const { choice, row } = each;
		if (choice?.kind === 'add') {
			const id = newId();
			edit.transactions[id] = transactionFor(each, choice.line, device);
			edit.rows.push({ ...row, transaction: id });
		} else if (choice?.kind === 'same') {
			const before = findTransaction(books, choice.id);
			const amount = Math.abs(row.amount);
			if (before && before.amount !== amount) edit.transactions[choice.id] = { ...before, amount, edited: editTime(before) };
			edit.rows.push({ ...row, transaction: choice.id });
		} else edit.rows.push(row);
	}
	return edit;
}
