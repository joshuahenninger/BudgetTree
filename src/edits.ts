// Every change a person can make to a budget. An edit is data and names only what changed, so it can
// be applied again on top of a newer copy of the budget.
import * as v from 'valibot';
import { decimalsOf } from './currency.ts';
import { Amount, BankRow, type Books, type Budget, Carryover, type Category, Currency, Id, Month, OrderItem, Rule, Text, Transaction, bankRowKey, fields, freshIn, inCurrency, monthOfDay, orderItemKey, ruleKey } from './files.ts';
import { startMonth, viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { addMonths, monthName } from './words.ts';

const name = v.exactOptional(Text);
const archived = v.exactOptional(v.boolean());

export const Edit = v.variant('kind', [
	fields({ kind: v.literal('start-month'), month: Month }),
	fields({ kind: v.literal('plan'), month: Month, line: Id, amount: Amount }),
	/** Sets how much of what a category carried in goes back to the budget this month. */
	fields({ kind: v.literal('move-back'), month: Month, line: Id, amount: Amount }),
	/** Adds the income source when the id is new. */
	fields({ kind: v.literal('income'), id: Id, change: fields({ name, archived }) }),
	/** Adds the group when the id is new. */
	fields({ kind: v.literal('group'), id: Id, change: fields({ name }) }),
	/** Adds the category when the id is new. A null carryover takes away its opening amount. */
	fields({ kind: v.literal('category'), id: Id, change: fields({ name, group: v.exactOptional(Id), archived, carryover: v.exactOptional(v.nullable(Carryover)) }) }),
	/** Adds the transaction, or replaces the one with this id unless that one was edited later. */
	fields({ kind: v.literal('transaction'), id: Id, transaction: Transaction }),
	fields({ kind: v.literal('delete-transaction'), id: Id }),
	/**
	 * Records rows from a bank's file, with the transactions they add or change. A row that was
	 * recorded before is skipped with its transaction, unless it was left out then and has one now.
	 */
	fields({ kind: v.literal('import'), rows: v.array(BankRow), transactions: v.record(Id, Transaction) }),
	/** Records items from an Amazon file. An item that was recorded before stays as it is. */
	fields({ kind: v.literal('orders'), items: v.array(OrderItem) }),
	/**
	 * Replaces the transaction of a charge with one for each category that its items are in. One of
	 * them has the charge's id. It does nothing when the total would change, when the charge was
	 * edited later, or when any of the items is part of a transaction already.
	 */
	fields({ kind: v.literal('itemize'), charge: Id, items: v.array(OrderItem), transactions: v.record(Id, Transaction) }),
	/** Names a bank account. It adds the account when the id is new. */
	fields({ kind: v.literal('account'), id: Id, name: Text }),
	/** Adds the rule, or replaces the one for the same amount from the payee. */
	fields({ kind: v.literal('rule'), rule: Rule }),
	fields({ kind: v.literal('delete-rule'), rule: Rule }),
	/** Puts an item right before another one in its list, or at the end when `before` is null. */
	fields({ kind: v.literal('move'), list: v.picklist(['income', 'groups', 'categories']), id: Id, before: v.nullable(Id) }),
	/** Deletes a line or group, and the rules for it. One that turns out to be in use is kept. */
	fields({ kind: v.literal('delete'), id: Id }),
	/** Changes the currency without converting any amount. See `canUseCurrency`. */
	fields({ kind: v.literal('currency'), currency: Currency }),
	/** Sets the month that nothing carries into. Null carries everything over again. */
	fields({ kind: v.literal('fresh-start'), month: v.nullable(Month) }),
]);
export type Edit = v.InferOutput<typeof Edit>;

export function newId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => (byte % 36).toString(36)).join('');
}

/** True when any month plans or records money for the income source or category. */
export function hasHistory({ months }: Books, id: string): boolean {
	return Object.values(months).some(({ planned, movedBack, transactions }) => planned[id] || movedBack?.[id] || Object.values(transactions).some(({ line }) => line === id));
}

/** True when anything in the budget has an amount. */
export function hasAmounts({ budget, months, bank, orders }: Books): boolean {
	return (
		bank.length > 0 ||
		orders.length > 0 ||
		budget.categories.some(({ carryover }) => carryover?.opening) ||
		Object.values(months).some(({ planned, transactions }) => Object.values(planned).some(Boolean) || Object.keys(transactions).length > 0)
	);
}

/**
 * True when the budget can change to this currency. Once it has amounts, the new currency needs the
 * same number of decimals. Otherwise $12.50 would turn into ¥1,250.
 */
export function canUseCurrency(books: Books, currency: string): boolean {
	return decimalsOf(currency) === decimalsOf(books.budget.currency) || !hasAmounts(books);
}

/** The list with one item changed, or with a new item at the end. */
function put<T extends { id: string }>(list: T[], id: string, change: (item: T | undefined) => T): T[] {
	const found = list.find((item) => item.id === id);
	return found ? list.map((item) => (item === found ? change(found) : item)) : [...list, change(undefined)];
}

function changeCategory(before: Category | undefined, id: string, change: Extract<Edit, { kind: 'category' }>['change'], groups: Budget['groups']): Category {
	const { archived = before?.archived ?? false, carryover = before?.carryover ?? null } = change;
	return {
		id,
		name: change.name ?? before?.name ?? 'New category',
		group: change.group ?? before?.group ?? groups[0]?.id ?? '',
		...(archived ? { archived } : {}),
		...(carryover ? { carryover } : {}),
	};
}

/** The list with one item in its new place. It stays as it is when either item is gone. */
function move<T extends { id: string }>(list: T[], id: string, before: string | null): T[] {
	const item = list.find((each) => each.id === id);
	const others = list.filter((each) => each !== item);
	const place = before === null ? others.length : others.findIndex((each) => each.id === before);
	return item && place >= 0 ? others.toSpliced(place, 0, item) : list;
}

function deleteItem(books: Books, id: string): Books {
	const { budget, rules } = books;
	if (hasHistory(books, id) || budget.categories.some(({ group }) => group === id)) return books;
	const without = <T extends { id: string }>(list: T[]) => list.filter((item) => item.id !== id);
	return { ...books, budget: { ...budget, income: without(budget.income), groups: without(budget.groups), categories: without(budget.categories) }, rules: rules.filter(({ line }) => line !== id) };
}

/** The transaction with this id, in whichever month it is. */
export function findTransaction({ months }: Books, id: string): Transaction | undefined {
	return Object.values(months).find(({ transactions }) => transactions[id])?.transactions[id];
}

function withoutTransaction(books: Books, id: string): Books {
	const months = Object.entries(books.months).map(([month, file]) => {
		const { [id]: found, ...transactions } = file.transactions;
		return [month, found ? { ...file, transactions } : file];
	});
	return { ...books, months: Object.fromEntries(months) };
}

/**
 * The `edited` time for a change made now to this transaction. It is always later than the last
 * one, even when the device that made the last one has a fast clock.
 */
export function editTime(before?: Transaction): string {
	return new Date(Math.max(Date.now(), before ? Date.parse(before.edited) + 1 : 0)).toISOString();
}

function putTransaction(books: Books, id: string, transaction: Transaction): Books {
	const before = findTransaction(books, id);
	if (before && Date.parse(before.edited) > Date.parse(transaction.edited)) return books;
	const month = monthOfDay(transaction.date);
	// Changing it in place keeps its position in the file, so the history shows only what changed.
	const moves = Object.entries(books.months).some(([each, { transactions }]) => each !== month && transactions[id]);
	const others = moves ? withoutTransaction(books, id) : books;
	const file = startMonth(others, month);
	return { ...others, months: { ...others.months, [month]: { ...file, transactions: { ...file.transactions, [id]: transaction } } } };
}

function importRows(books: Books, { rows, transactions }: Extract<Edit, { kind: 'import' }>): Books {
	const recorded = new Map(books.bank.map((row) => [bankRowKey(row), row]));
	const fresh = rows.filter((row) => {
		const before = recorded.get(bankRowKey(row));
		return !before || (!before.transaction && row.transaction);
	});
	for (const row of fresh) recorded.set(bankRowKey(row), row);
	const added = fresh.flatMap(({ transaction: id }) => (id && transactions[id] ? [[id, transactions[id]] as const] : []));
	return added.reduce((before, [id, transaction]) => putTransaction(before, id, transaction), { ...books, bank: [...recorded.values()] });
}

function recordItems(books: Books, items: OrderItem[]): Books {
	const recorded = new Set(books.orders.map(orderItemKey));
	return { ...books, orders: [...books.orders, ...items.filter((item) => !recorded.has(orderItemKey(item)))] };
}

function itemize(books: Books, { charge, items, transactions }: Extract<Edit, { kind: 'itemize' }>): Books {
	const before = findTransaction(books, charge);
	const after = transactions[charge];
	const parts = Object.entries(transactions);
	const sorted = new Map(items.map((item) => [orderItemKey(item), item]));
	const isTaken = books.orders.some((item) => item.transaction !== undefined && sorted.has(orderItemKey(item)));
	if (!before || !after || isTaken || Date.parse(before.edited) > Date.parse(after.edited)) return books;
	if (parts.reduce((sum, [, { amount }]) => sum + amount, 0) !== before.amount) return books;
	const orders = recordItems(books, items).orders.map((item) => sorted.get(orderItemKey(item)) ?? item);
	return parts.reduce((each, [id, transaction]) => putTransaction(each, id, transaction), { ...books, orders });
}

/** The rules with this one in them. It takes the place of one for the same amount from the payee. */
export function putRule(rules: Rule[], rule: Rule): Rule[] {
	const place = rules.findIndex((each) => ruleKey(each) === ruleKey(rule));
	return place < 0 ? [...rules, rule] : rules.toSpliced(place, 1, rule);
}

function moveBack(books: Books, { month, line, amount }: Extract<Edit, { kind: 'move-back' }>): Books {
	const { movedBack = {}, ...file } = startMonth(books, month);
	const { [line]: _, ...others } = movedBack;
	const moved = amount ? { ...others, [line]: amount } : others;
	return { ...books, months: { ...books.months, [month]: { ...file, ...(Object.keys(moved).length ? { movedBack: moved } : {}) } } };
}

export function applyEdit(books: Books, edit: Edit): Books {
	const { budget, months } = books;
	switch (edit.kind) {
		case 'start-month':
			return months[edit.month] ? books : { ...books, months: { ...months, [edit.month]: startMonth(books, edit.month) } };
		case 'plan': {
			const file = startMonth(books, edit.month);
			const { [edit.line]: _, ...others } = file.planned;
			const planned = edit.amount ? { ...file.planned, [edit.line]: edit.amount } : others;
			return { ...books, months: { ...months, [edit.month]: { ...file, planned } } };
		}
		case 'move-back':
			return moveBack(books, edit);
		case 'income': {
			const { id, change } = edit;
			const income = put(budget.income, id, (before) => {
				const archived = change.archived ?? before?.archived ?? false;
				return { id, name: change.name ?? before?.name ?? 'New income', ...(archived ? { archived } : {}) };
			});
			return { ...books, budget: { ...budget, income } };
		}
		case 'group': {
			const { id, change } = edit;
			return { ...books, budget: { ...budget, groups: put(budget.groups, id, (before) => ({ id, name: change.name ?? before?.name ?? 'New group' })) } };
		}
		case 'category': {
			const { id, change } = edit;
			return { ...books, budget: { ...budget, categories: put(budget.categories, id, (before) => changeCategory(before, id, change, budget.groups)) } };
		}
		case 'transaction':
			return putTransaction(books, edit.id, edit.transaction);
		case 'delete-transaction':
			return withoutTransaction(books, edit.id);
		case 'import':
			return importRows(books, edit);
		case 'orders':
			return recordItems(books, edit.items);
		case 'itemize':
			return itemize(books, edit);
		case 'account': {
			const { id, name } = edit;
			return { ...books, accounts: put(books.accounts, id, () => ({ id, name })) };
		}
		case 'rule':
			return { ...books, rules: putRule(books.rules, edit.rule) };
		case 'delete-rule':
			return { ...books, rules: books.rules.filter((each) => ruleKey(each) !== ruleKey(edit.rule)) };
		case 'move':
			return { ...books, budget: { ...budget, [edit.list]: move<{ id: string }>(budget[edit.list], edit.id, edit.before) } };
		case 'delete':
			return deleteItem(books, edit.id);
		case 'currency':
			return canUseCurrency(books, edit.currency) ? { ...books, budget: inCurrency(budget, edit.currency) } : books;
		case 'fresh-start':
			return { ...books, budget: freshIn(budget, edit.month) };
		default: {
			const unreachable: never = edit;
			return unreachable;
		}
	}
}

/**
 * The edits that plan the next month from what this one spent, and the ones that undo them.
 *
 * A category with nothing spent keeps its plan. An income source gets what came in only when the next
 * month plans nothing for it, because one odd paycheck shouldn't change the usual amount.
 * @param isFresh Whether the next month also starts fresh.
 */
export function planFromSpending(books: Books, month: Month, isFresh: boolean): { edits: Edit[]; undo: Edit[] } {
	const next = addMonths(month, 1);
	const { planned, movedBack = {} } = startMonth(books, next);
	const { income, groups } = viewMonth(books, month, month);
	const spent = groups.flatMap(({ categories }) => categories).filter((line) => !line.archived && line.spent > 0);
	const received = income.filter((line) => !line.archived && line.received > 0 && !planned[line.id]);
	const amounts = [...spent.map((line) => ({ line: line.id, amount: line.spent })), ...received.map((line) => ({ line: line.id, amount: line.received }))];
	const plan = (line: string, amount: number): Edit => ({ kind: 'plan', month: next, line, amount });
	// Money that was carried in and moved back is gone after a fresh start, so moving it back has to go too.
	const fresh = (from: Month | null, moved: (amount: number) => number): Edit[] => [
		{ kind: 'fresh-start', month: from },
		...Object.entries(movedBack).map(([line, amount]): Edit => ({ kind: 'move-back', month: next, line, amount: moved(amount) })),
	];
	return {
		edits: [{ kind: 'start-month', month: next }, ...amounts.map(({ line, amount }) => plan(line, amount)), ...(isFresh ? fresh(next, () => 0) : [])],
		undo: [...amounts.map(({ line }) => plan(line, planned[line] ?? 0)), ...(isFresh ? fresh(books.budget.freshFrom ?? null, (amount) => amount) : [])],
	};
}

/** Says what the edits did, for the repo's history. */
export function describeEdits(before: Books, after: Books, edits: Edit[]): string {
	const [edit, ...more] = edits;
	if (!edit || more.length) return `Make ${edits.length} changes`;
	const items = [after.budget, before.budget].flatMap(({ income, groups, categories }) => [...income, ...groups, ...categories]);
	const nameOf = (id: string) => items.find((item) => item.id === id)?.name ?? 'an item';
	// The history is in English, so it reads the same whichever device saved.
	const money = moneyIn(after.budget.currency, 'en-US');
	switch (edit.kind) {
		case 'start-month':
			return `Start ${monthName(edit.month, 'en')}`;
		case 'plan':
			return `Plan ${money.format(edit.amount)} for ${nameOf(edit.line)} in ${monthName(edit.month, 'en')}`;
		case 'move-back':
			return `Move ${money.format(edit.amount)} from ${nameOf(edit.line)} back to the budget in ${monthName(edit.month, 'en')}`;
		case 'transaction': {
			const { payee, amount } = edit.transaction;
			return `${findTransaction(before, edit.id) ? 'Change' : 'Add'} ${payee} ${money.format(amount)}`;
		}
		case 'delete-transaction':
			return `Delete ${findTransaction(before, edit.id)?.payee ?? 'a transaction'}`;
		case 'account':
			return `Name the account ${edit.name}`;
		case 'import': {
			const added = Object.keys(edit.transactions).length;
			return added ? `Import ${added} transaction${added === 1 ? '' : 's'}` : 'Remember rows from a bank file';
		}
		case 'orders':
			return `Remember ${edit.items.length} Amazon item${edit.items.length === 1 ? '' : 's'}`;
		case 'itemize': {
			const { payee, amount } = findTransaction(before, edit.charge) ?? edit.transactions[edit.charge]!;
			return `Sort ${payee} ${money.format(amount)}`;
		}
		case 'rule':
			return `Always put ${edit.rule.payee} ${money.format(edit.rule.amount)} in ${nameOf(edit.rule.line)}`;
		case 'delete-rule':
			return `Delete the rule for ${edit.rule.payee} ${money.format(edit.rule.amount)}`;
		case 'move':
			return `Move ${nameOf(edit.id)}`;
		case 'delete':
			return `Delete ${nameOf(edit.id)}`;
		case 'currency':
			return `Change the currency to ${edit.currency}`;
		case 'fresh-start':
			return edit.month ? `Start fresh in ${monthName(edit.month, 'en')}` : 'Carry everything over again';
		default:
			return `Change ${nameOf(edit.id)}`;
	}
}
