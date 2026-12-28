// The budget math. Pure: the app, the commands, and the tests all get their numbers here.
import { type Amount, type Books, type Budget, type Category, type Month, type MonthFile, type Transaction, UNKNOWN, groupBy } from './files.ts';

/** The parts of the books that the numbers come from. */
export type Plans = Pick<Books, 'budget' | 'months'>;

export interface IncomeView {
	id: string;
	name: string;
	archived: boolean;
	planned: Amount;
	received: Amount;
	/** What it adds to the budget this month: what came in, or the plan until something does. */
	counted: Amount;
}

export interface CategoryView {
	id: string;
	name: string;
	archived: boolean;
	planned: Amount;
	/** What was spent, less any refunds. */
	spent: Amount;
	/** The balance from last month. It is below zero when the category was overspent. */
	carriedIn: Amount;
	/** What was carried in and then moved back to the budget this month. */
	movedBack: Amount;
	left: Amount;
}

export interface MonthView {
	month: Month;
	/** False when the month has no file yet. */
	started: boolean;
	/** What earlier months had left to budget. */
	carriedIn: Amount;
	/** Income that has no job yet, with what was carried in. */
	leftToBudget: Amount;
	income: IncomeView[];
	groups: { id: string; name: string; categories: CategoryView[] }[];
	/** What has no category yet, in this month and every one before it. `left` is below zero when it is mostly spending. */
	unknown: { count: number; left: Amount };
}

/** Where a month's money came from and went. */
export interface MoneyFlow {
	/** Everything that came in, except refunds to a category. */
	received: Amount;
	/** Everything that went out, less refunds. It is the total of `lines`. */
	spent: Amount;
	/** The most spent first. */
	lines: SpendingLine[];
}

interface Purchases {
	/** What was spent, less any refunds. */
	spent: Amount;
	/** How many purchases there were. A refund isn't one. */
	count: number;
}

export interface SpendingLine extends Purchases {
	/** The category's id, or `UNKNOWN` for purchases that have none yet. */
	id: string;
	/** The most spent first. */
	payees: (Purchases & { name: string })[];
}

const total = (amounts: Amount[]) => amounts.reduce((sum, amount) => sum + amount, 0);

/** Above zero for money out, and below zero for money in. */
const outflow = ({ type, amount }: Transaction): Amount => (type === 'spent' ? amount : -amount);

/** Money out less money in, by line. */
function netSpending(file: MonthFile): Map<string, Amount> {
	const net = new Map<string, Amount>();
	for (const each of Object.values(file.transactions)) net.set(each.line, (net.get(each.line) ?? 0) + outflow(each));
	return net;
}

/** The first month whose money can carry into this one. It sorts before every month when all of them can. */
export const carriesFrom = ({ freshFrom = '' }: Budget, month: Month): Month => (month >= freshFrom ? freshFrom : '');

/**
 * The transactions with no category, by id, through the end of this month. After a fresh start, the
 * ones from before it don't count. One whose category was deleted on another device counts too, so
 * its money is never lost from the numbers.
 */
export function uncategorized({ budget, months }: Plans, month: Month): [string, Transaction][] {
	const known = new Set([...budget.income, ...budget.categories].map(({ id }) => id));
	return Object.entries(months)
		.filter(([each]) => each >= carriesFrom(budget, month) && each <= month)
		.flatMap(([, { transactions }]) => Object.entries(transactions).filter(([, { line }]) => !known.has(line)));
}

/**
 * Works out every number for one month.
 * @param now The month it is today. In a month before it, income that never came doesn't count.
 */
export function viewMonth({ budget, months }: Plans, month: Month, now: Month): MonthView {
	const since = carriesFrom(budget, month);
	const ledger = Object.entries(months)
		.filter(([each]) => each >= since && each <= month)
		.map(([each, { planned, movedBack = {} }]) => ({ month: each, planned, movedBack, net: netSpending(months[each]!) }));
	const earlier = ledger.filter((entry) => entry.month < month);
	const current = ledger.find((entry) => entry.month === month);
	const plannedFor = (id: string) => current?.planned[id] ?? 0;
	const spentOn = (id: string) => current?.net.get(id) ?? 0;

	function carriedInto({ id, carryover }: Category): Amount {
		// An opening amount is the whole balance at that point, so nothing before it counts.
		const opened = carryover && month >= carryover.from && carryover.from >= since ? carryover : { from: '', opening: 0 };
		const counted = earlier.filter((entry) => entry.month >= opened.from);
		return opened.opening + total(counted.map((entry) => (entry.planned[id] ?? 0) - (entry.movedBack[id] ?? 0) - (entry.net.get(id) ?? 0)));
	}

	function countedFor(id: string, { month: each, planned, net }: (typeof ledger)[number]): Amount {
		const received = net.get(id);
		if (received !== undefined) return 0 - received;
		// A month with no income entered keeps its plan, for people who only enter what they spend.
		const neverCame = each < now && budget.income.some((source) => net.has(source.id));
		return neverCame ? 0 : (planned[id] ?? 0);
	}

	const withoutJob = (entry: (typeof ledger)[number]) =>
		total(budget.income.map(({ id }) => countedFor(id, entry))) - total(budget.categories.map(({ id }) => (entry.planned[id] ?? 0) - (entry.movedBack[id] ?? 0)));
	const carriedIn = total(earlier.map(withoutJob));

	const categories = budget.categories.map((category) => {
		const planned = plannedFor(category.id);
		const spent = spentOn(category.id);
		const carriedIn = carriedInto(category);
		const movedBack = current?.movedBack[category.id] ?? 0;
		const view: CategoryView = { id: category.id, name: category.name, archived: category.archived ?? false, planned, spent, carriedIn, movedBack, left: carriedIn - movedBack + planned - spent };
		return { category, view };
	});
	const income = budget.income.map(({ id, name, archived = false }): IncomeView => ({ id, name, archived, planned: plannedFor(id), received: 0 - spentOn(id), counted: current ? countedFor(id, current) : 0 }));

	// An archived line still shows in a month where it holds money, so the visible numbers add up.
	const shownIn = (inGroup: (group: string) => boolean) =>
		categories
			.filter(({ category, view }) => inGroup(category.group) && (!view.archived || view.planned || view.spent || view.movedBack || view.left))
			.map(({ view }) => view);

	const groups = budget.groups.map(({ id, name }) => ({ id, name, categories: shownIn((group) => group === id) }));
	// Two devices can delete a group and add to it at the same time. Its categories stay visible here.
	const known = new Set(budget.groups.map(({ id }) => id));
	const lost = shownIn((group) => !known.has(group));
	if (lost.length) groups.push({ id: '', name: 'Other', categories: lost });

	const unsorted = uncategorized({ budget, months }, month).map(([, each]) => 0 - outflow(each));

	return {
		month,
		started: current !== undefined,
		carriedIn,
		leftToBudget: carriedIn + (current ? withoutJob(current) : 0),
		income: income.filter(({ archived, planned, received }) => !archived || planned || received),
		groups,
		unknown: { count: unsorted.length, left: total(unsorted) },
	};
}

/** Adds up what came in and went out in one month. Nothing from another month is in it. */
export function moneyFlow({ budget, months }: Plans, month: Month): MoneyFlow {
	const income = new Set(budget.income.map(({ id }) => id));
	const categories = new Set(budget.categories.map(({ id }) => id));
	const lineOf = ({ line }: Transaction) => (categories.has(line) ? line : UNKNOWN);
	// Nobody has said yet whether money received with no category is a refund, so it counts as money in.
	const cameIn = (each: Transaction) => income.has(each.line) || (each.type === 'received' && lineOf(each) === UNKNOWN);
	const purchases = (entries: Transaction[]): Purchases => ({ spent: total(entries.map(outflow)), count: entries.filter(({ type }) => type === 'spent').length });
	const mostFirst = (a: Purchases, b: Purchases) => b.spent - a.spent;

	const all = Object.values(months[month]?.transactions ?? {});
	const out = all.filter((each) => !cameIn(each));
	const lines = [...groupBy(out, lineOf)].map(([id, entries]): SpendingLine => {
		const payees = [...groupBy(entries, ({ payee }) => payee.toLowerCase()).values()].map((same) => ({ name: same[0]!.payee, ...purchases(same) }));
		return { id, ...purchases(entries), payees: payees.sort(mostFirst) };
	});
	return { received: 0 - total(all.filter(cameIn).map(outflow)), spent: purchases(out).spent, lines: lines.sort(mostFirst) };
}

/** The most that can move back to the budget this month: what was carried in and is still there. */
export const mostToMoveBack = ({ carriedIn, movedBack, left }: CategoryView): Amount => Math.max(0, Math.min(carriedIn, left + movedBack));

/** True when the plan can change to match what was spent. With nothing spent, or only refunds, there is nothing to match. */
export const canMatchSpent = ({ planned, spent }: CategoryView): boolean => spent > 0 && spent !== planned;

/** The latest month before this one, whose plan a new month copies. Null when there is none. */
export function planSource({ months }: Pick<Books, 'months'>, month: Month): Month | null {
	const before = Object.keys(months).filter((each) => each < month);
	return before.sort().at(-1) ?? null;
}

/**
 * The file a new month starts with: the planned amounts from the latest month before it, without
 * archived lines. A month that has already started comes back unchanged.
 */
export function startMonth(books: Plans, month: Month): MonthFile {
	const { budget, months } = books;
	const existing = months[month];
	if (existing) return existing;
	const source = planSource(books, month);
	const before = source ? months[source]!.planned : {};
	const active = [...budget.income, ...budget.categories].filter((line) => !line.archived && before[line.id]);
	return { planned: Object.fromEntries(active.map(({ id }) => [id, before[id]!])), transactions: {} };
}
