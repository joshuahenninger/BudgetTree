// Every change a person can make to a budget. An edit is data and names only what changed, so it can
// be applied again on top of a newer copy of the budget.
import * as v from 'valibot';
import { type Books, type Budget, Carryover, type Category, Cents, Id, Month, Text, Transaction, fields, monthOfDay } from './files.ts';
import { startMonth } from './math.ts';
import { formatMoney, monthName } from './words.ts';

const name = v.exactOptional(Text);
const archived = v.exactOptional(v.boolean());

export const Edit = v.variant('kind', [
	fields({ kind: v.literal('start-month'), month: Month }),
	fields({ kind: v.literal('plan'), month: Month, line: Id, amount: Cents }),
	/** Adds the income source when the id is new. */
	fields({ kind: v.literal('income'), id: Id, change: fields({ name, archived }) }),
	/** Adds the group when the id is new. */
	fields({ kind: v.literal('group'), id: Id, change: fields({ name }) }),
	/** Adds the category when the id is new. A null carryover turns it off. */
	fields({ kind: v.literal('category'), id: Id, change: fields({ name, group: v.exactOptional(Id), archived, carryover: v.exactOptional(v.nullable(Carryover)) }) }),
	/** Adds the transaction, or replaces the one with this id unless that one was edited later. */
	fields({ kind: v.literal('transaction'), id: Id, transaction: Transaction }),
	fields({ kind: v.literal('delete-transaction'), id: Id }),
	/** Puts an item right before another one in its list, or at the end when `before` is null. */
	fields({ kind: v.literal('move'), list: v.picklist(['income', 'groups', 'categories']), id: Id, before: v.nullable(Id) }),
	/** Deletes a line or group. One that turns out to be in use is kept. */
	fields({ kind: v.literal('delete'), id: Id }),
]);
export type Edit = v.InferOutput<typeof Edit>;

export function newId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => (byte % 36).toString(36)).join('');
}

/** True when any month plans or records money for the income source or category. */
export function hasHistory({ months }: Books, id: string): boolean {
	return Object.values(months).some(({ planned, transactions }) => planned[id] || Object.values(transactions).some(({ line }) => line === id));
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
	const { budget } = books;
	if (hasHistory(books, id) || budget.categories.some(({ group }) => group === id)) return books;
	const without = <T extends { id: string }>(list: T[]) => list.filter((item) => item.id !== id);
	return { ...books, budget: { ...budget, income: without(budget.income), groups: without(budget.groups), categories: without(budget.categories) } };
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

export function applyEdit(books: Books, edit: Edit): Books {
	const { budget, months } = books;
	switch (edit.kind) {
		case 'start-month':
			return months[edit.month] ? books : { budget, months: { ...months, [edit.month]: startMonth(books, edit.month) } };
		case 'plan': {
			const file = startMonth(books, edit.month);
			const { [edit.line]: _, ...others } = file.planned;
			const planned = edit.amount ? { ...file.planned, [edit.line]: edit.amount } : others;
			return { budget, months: { ...months, [edit.month]: { ...file, planned } } };
		}
		case 'income': {
			const { id, change } = edit;
			const income = put(budget.income, id, (before) => {
				const archived = change.archived ?? before?.archived ?? false;
				return { id, name: change.name ?? before?.name ?? 'New income', ...(archived ? { archived } : {}) };
			});
			return { months, budget: { ...budget, income } };
		}
		case 'group': {
			const { id, change } = edit;
			return { months, budget: { ...budget, groups: put(budget.groups, id, (before) => ({ id, name: change.name ?? before?.name ?? 'New group' })) } };
		}
		case 'category': {
			const { id, change } = edit;
			return { months, budget: { ...budget, categories: put(budget.categories, id, (before) => changeCategory(before, id, change, budget.groups)) } };
		}
		case 'transaction':
			return putTransaction(books, edit.id, edit.transaction);
		case 'delete-transaction':
			return withoutTransaction(books, edit.id);
		case 'move':
			return { months, budget: { ...budget, [edit.list]: move<{ id: string }>(budget[edit.list], edit.id, edit.before) } };
		case 'delete':
			return deleteItem(books, edit.id);
		default: {
			const unreachable: never = edit;
			return unreachable;
		}
	}
}

/** Says what the edits did, for the repo's history. */
export function describeEdits(before: Books, after: Books, edits: Edit[]): string {
	const [edit, ...more] = edits;
	if (!edit || more.length) return `Make ${edits.length} changes`;
	const items = [after.budget, before.budget].flatMap(({ income, groups, categories }) => [...income, ...groups, ...categories]);
	const nameOf = (id: string) => items.find((item) => item.id === id)?.name ?? 'an item';
	switch (edit.kind) {
		case 'start-month':
			return `Start ${monthName(edit.month)}`;
		case 'plan':
			return `Plan ${formatMoney(edit.amount)} for ${nameOf(edit.line)} in ${monthName(edit.month)}`;
		case 'transaction': {
			const { payee, amount } = edit.transaction;
			return `${findTransaction(before, edit.id) ? 'Change' : 'Add'} ${payee} ${formatMoney(amount)}`;
		}
		case 'delete-transaction':
			return `Delete ${findTransaction(before, edit.id)?.payee ?? 'a transaction'}`;
		case 'move':
			return `Move ${nameOf(edit.id)}`;
		case 'delete':
			return `Delete ${nameOf(edit.id)}`;
		default:
			return `Change ${nameOf(edit.id)}`;
	}
}
