// What a budget's files hold, and how they are read and written.
import * as v from 'valibot';
import { CURRENCIES, DEFAULT_CURRENCY } from './currency.ts';

export const BUDGET_FILE = 'budget.json';
export const monthFile = (month: Month) => `months/${month}.json`;
export const ACCOUNTS_FILE = 'bank/accounts.json';
export const RULES_FILE = 'rules.json';
export const bankFile = (month: Month) => `bank/${month}.json`;
export const orderFile = (month: Month) => `orders/${month}.json`;
const MONTHLY = /^(months|bank|orders)\/(\d{4}-(?:0[1-9]|1[0-2]))\.json$/;
/** The kind of monthly file and its month, or null when the path isn't one. */
export function monthlyFile(path: string): { folder: 'months' | 'bank' | 'orders'; month: Month } | null {
	const [, folder, month = ''] = path.match(MONTHLY) ?? [];
	return folder === 'months' || folder === 'bank' || folder === 'orders' ? { folder, month } : null;
}

export const Id = v.pipe(v.string(), v.minLength(1, 'This is empty'));
export const Text = v.pipe(v.string(), v.trim(), v.minLength(1, 'This is empty'));
export const Amount = v.pipe(v.number(), v.safeInteger("Money is a whole number of the currency's smallest unit, such as 1250 for $12.50"));
export const Currency = v.picklist(CURRENCIES, "BudgetTree doesn't know this currency. A currency looks like EUR");
export const Month = v.pipe(v.string(), v.regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'A month looks like 2026-12'));
const Day = v.pipe(
	v.string(),
	v.check((day) => {
		const time = Date.parse(`${day}T00:00:00Z`);
		return !Number.isNaN(time) && new Date(time).toISOString().startsWith(day) && day.length === 10;
	}, 'A date looks like 2026-12-22'),
);
const Archived = v.exactOptional(v.literal(true));

/** An object that refuses a field it doesn't know. Dropping one silently would erase it at the next save. */
export const fields = <const E extends v.ObjectEntries>(entries: E) =>
	v.strictObject(entries, (issue) => {
		if (issue.expected === 'never') return `BudgetTree doesn't have a field called ${issue.received}`;
		return issue.received === 'undefined' ? `The field ${issue.expected} is missing` : 'This should be a group of fields in { }';
	});

export const Carryover = fields({ from: Month, opening: Amount });

const BudgetSchema = fields({
	version: v.literal(1),
	currency: v.exactOptional(Currency),
	/** The month that nothing carries into. The ones before it only show what was planned and spent. */
	freshFrom: v.exactOptional(Month),
	income: v.array(fields({ id: Id, name: Text, archived: Archived })),
	groups: v.array(fields({ id: Id, name: Text })),
	categories: v.array(
		fields({
			id: Id,
			name: Text,
			group: Id,
			archived: Archived,
			carryover: v.exactOptional(Carryover),
		}),
	),
});

const Direction = v.picklist(['spent', 'received']);
const Paid = v.pipe(Amount, v.minValue(1, 'An amount is more than zero. The type says which way the money went'));

export const Transaction = fields({
	type: Direction,
	date: Day,
	amount: Paid,
	line: Id,
	payee: Text,
	note: v.exactOptional(Text),
	by: Text,
	edited: v.pipe(v.string(), v.isoTimestamp('A time looks like 2026-12-22T18:04:11.000Z')),
});

/** The category for one exact amount from a payee. It wins over the payee's usual category. */
export const Rule = fields({ payee: Text, type: Direction, amount: Paid, line: Id });
const RulesSchema = fields({ rules: v.array(Rule) });

const MonthSchema = fields({
	planned: v.record(Id, v.pipe(Amount, v.minValue(0, "A planned amount can't be less than zero"))),
	movedBack: v.exactOptional(v.record(Id, v.pipe(Amount, v.minValue(1, 'An amount moved back is more than zero')))),
	transactions: v.record(Id, Transaction),
});

/** 2 for the second of the entries that are the same in everything else, and so on. The first has none. */
const Copy = v.exactOptional(v.pipe(v.number(), v.safeInteger(), v.minValue(2, 'The first row has no copy number, and the second is 2')));

/** One row of a bank's file, and what became of it. */
export const BankRow = fields({
	/** The id of the account it is from. */
	account: Id,
	date: Day,
	/** Below zero when money left the account. */
	amount: Amount,
	/** What the bank wrote, with single spaces. */
	text: Text,
	copy: Copy,
	/** The transaction it was added as or matched with, which may be deleted since. A row that was left out has none. */
	transaction: v.exactOptional(Id),
});

/** One item from an Amazon order, and what became of it. */
export const OrderItem = fields({
	/** The order's number. */
	order: Id,
	/** The day it shipped, which is about when the card was charged. */
	date: Day,
	/** What was paid for it, with its tax, shipping, and discounts. */
	amount: Paid,
	name: Text,
	copy: Copy,
	/** The transaction it is part of, which may be deleted since. An item that waits for its charge or its category has none. */
	transaction: v.exactOptional(Id),
});

const BankSchema = fields({ rows: v.array(BankRow) });
const OrdersSchema = fields({ items: v.array(OrderItem) });
const Account = fields({ id: Id, name: Text });
const AccountsSchema = fields({ accounts: v.array(Account) });

/** A whole number of the currency's smallest unit, which is cents for dollars and yen for yen. */
export type Amount = number;
/** Such as "2026-12". Months sort and compare as text. */
export type Month = string;
/** Such as "2026-12-22". */
export type Day = string;
export type Budget = v.InferOutput<typeof BudgetSchema>;
export type Category = Budget['categories'][number];
export type MonthFile = v.InferOutput<typeof MonthSchema>;
export type Transaction = v.InferOutput<typeof Transaction>;
export type Rule = v.InferOutput<typeof Rule>;
export type BankRow = v.InferOutput<typeof BankRow>;
export type OrderItem = v.InferOutput<typeof OrderItem>;
/** A bank account that files are imported from. BudgetTree doesn't track its balance. */
export type Account = v.InferOutput<typeof Account>;

/** The budget with its currency set. A budget in the default currency doesn't name it. */
export function inCurrency({ version, currency: _, ...rest }: Budget, currency: string): Budget {
	return { version, ...(currency === DEFAULT_CURRENCY ? {} : { currency }), ...rest };
}

/** The budget with the month it starts fresh in, or with none so that everything carries over. */
export function freshIn({ version, currency, freshFrom: _, ...rest }: Budget, month: Month | null): Budget {
	return { version, ...(currency ? { currency } : {}), ...(month ? { freshFrom: month } : {}), ...rest };
}

export const monthOfDay = (day: Day): Month => day.slice(0, 7);

/**
 * The `line` of a transaction that has no category yet. Every budget has it, and no file lists it,
 * so it can't be renamed, archived, or deleted.
 */
export const UNKNOWN = 'unknown';

/** What a row says, for finding it in any account. Two accounts can have rows that say the same. */
export const bankLineKey = ({ date, amount, text, copy = 1 }: Omit<BankRow, 'account'>): string => JSON.stringify([date, amount, text, copy]);
/** The same for two copies of one bank row, and different for any other two rows. */
export const bankRowKey = ({ account, ...line }: BankRow): string => JSON.stringify([account, bankLineKey(line)]);

/** The same for two copies of one order item, and different for any other two items. */
export const orderItemKey = ({ order, date, amount, name, copy = 1 }: OrderItem): string => JSON.stringify([order, date, amount, name, copy]);

/** The same for everything that one rule covers. Capital letters in the payee don't matter. */
export const ruleKey = ({ type, amount, payee }: Pick<Rule, 'type' | 'amount' | 'payee'>): string => JSON.stringify([type, amount, payee.trim().toLowerCase()]);

/** Everything in a budget repo that BudgetTree reads. */
export interface Books {
	budget: Budget;
	months: Record<Month, MonthFile>;
	/** Every bank row that was imported, so that importing it again does nothing. */
	bank: BankRow[];
	accounts: Account[];
	/** Every order item that was imported. An item waits here until its charge is in the budget. */
	orders: OrderItem[];
	rules: Rule[];
}

/** Something wrong in a file. */
export interface Issue {
	file: string;
	/** Where in the file, such as "categories.0.name", or null for the whole file. */
	at: string | null;
	message: string;
}

function read<S extends v.GenericSchema>(file: string, text: string, schema: S): { data: v.InferOutput<S> } | { issues: [Issue, ...Issue[]] } {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return { issues: [{ file, at: null, message: "This isn't valid JSON. GitHub's history for the file has the last good version" }] };
	}
	const result = v.safeParse(schema, json);
	if (result.success) return { data: result.output };
	const [first, ...rest] = result.issues;
	const describe = (issue: v.BaseIssue<unknown>): Issue => ({ file, at: v.getDotPath(issue), message: issue.message });
	return { issues: [describe(first), ...rest.map(describe)] };
}

export const describeIssue = ({ file, at, message }: Issue) => `${file}${at ? ` at ${at}` : ''}: ${message}`;

/** Reads the files by path. Either every file is good, or `issues` lists what is wrong in all of them. */
export function readBooks(files: Record<string, string>): { books: Books } | { issues: [Issue, ...Issue[]] } {
	const issues: Issue[] = [];
	const months: Books['months'] = {};
	const bank: BankRow[] = [];
	const accounts: Account[] = [];
	const orders: OrderItem[] = [];
	const rules: Rule[] = [];
	const budget = read(BUDGET_FILE, files[BUDGET_FILE] ?? '', BudgetSchema);
	if ('issues' in budget) issues.push(...budget.issues);
	for (const [path, text] of Object.entries(files)) {
		const file = monthlyFile(path);
		if (file?.folder === 'months') {
			const result = read(path, text, MonthSchema);
			if ('issues' in result) issues.push(...result.issues);
			else months[file.month] = result.data;
		} else if (file?.folder === 'orders') {
			const result = read(path, text, OrdersSchema);
			if ('issues' in result) issues.push(...result.issues);
			else orders.push(...result.data.items);
		} else if (file) {
			const result = read(path, text, BankSchema);
			if ('issues' in result) issues.push(...result.issues);
			else bank.push(...result.data.rows);
		} else if (path === ACCOUNTS_FILE) {
			const result = read(path, text, AccountsSchema);
			if ('issues' in result) issues.push(...result.issues);
			else accounts.push(...result.data.accounts);
		} else if (path === RULES_FILE) {
			const result = read(path, text, RulesSchema);
			if ('issues' in result) issues.push(...result.issues);
			else rules.push(...result.data.rules);
		}
	}
	const [first, ...rest] = issues;
	if (first) return { issues: [first, ...rest] };
	if ('issues' in budget) return { issues: budget.issues };
	return { books: { budget: budget.data, months, bank, accounts, orders, rules } };
}

const format = (data: Budget | MonthFile | v.InferOutput<typeof BankSchema> | v.InferOutput<typeof OrdersSchema> | v.InferOutput<typeof AccountsSchema> | v.InferOutput<typeof RulesSchema>) => `${JSON.stringify(data, null, 2)}\n`;

/** The entries by key, with the keys in the order they first appear. */
export function groupBy<T>(entries: T[], keyOf: (entry: T) => string): Map<string, T[]> {
	const groups = new Map<string, T[]>();
	for (const entry of entries) groups.set(keyOf(entry), [...(groups.get(keyOf(entry)) ?? []), entry]);
	return groups;
}

const byMonth = <T extends { date: Day }>(entries: T[]) => [...groupBy(entries, ({ date }) => monthOfDay(date))];

function allFiles({ budget, months, bank, accounts, orders, rules }: Books): Record<string, string> {
	const files = Object.entries(months).map(([month, file]) => [monthFile(month), format(file)]);
	const imported = byMonth(bank).map(([month, rows]) => [bankFile(month), format({ rows })]);
	const ordered = byMonth(orders).map(([month, items]) => [orderFile(month), format({ items })]);
	const named = accounts.length ? { [ACCOUNTS_FILE]: format({ accounts }) } : {};
	const ruled = rules.length ? { [RULES_FILE]: format({ rules }) } : {};
	return { [BUDGET_FILE]: format(budget), ...Object.fromEntries([...files, ...imported, ...ordered]), ...named, ...ruled };
}

/** The files to write to turn `before` into `after`, by path. Without `before`, that is every file. */
export function changedFiles(before: Books | null, after: Books): Record<string, string> {
	const old = before ? allFiles(before) : {};
	// A save can't delete a file, so the last rule to go leaves an empty list.
	const emptied = old[RULES_FILE] && !after.rules.length ? { [RULES_FILE]: format({ rules: [] }) } : {};
	return Object.fromEntries(Object.entries({ ...allFiles(after), ...emptied }).filter(([path, text]) => text !== old[path]));
}
