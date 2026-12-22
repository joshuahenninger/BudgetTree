// The budget math. Pure: the app, the commands, and the tests all get their numbers here.
import type { Amount, Books, Category, Month, MonthFile } from './files.ts';

export interface IncomeView {
	id: string;
	name: string;
	archived: boolean;
	planned: Amount;
	received: Amount;
}

export interface CategoryView {
	id: string;
	name: string;
	archived: boolean;
	planned: Amount;
	/** What was spent, less any refunds. */
	spent: Amount;
	/** The balance from last month, or null when the category starts each month fresh. */
	carriedIn: Amount | null;
	/** What was carried in and then moved back to the budget this month. */
	movedBack: Amount;
	left: Amount;
}

export interface MonthView {
	month: Month;
	/** False when the month has no file yet. */
	started: boolean;
	leftToBudget: Amount;
	income: IncomeView[];
	groups: { id: string; name: string; categories: CategoryView[] }[];
}

const total = (amounts: Amount[]) => amounts.reduce((sum, amount) => sum + amount, 0);

/** Money out less money in, by line. */
function netSpending(file: MonthFile): Map<string, Amount> {
	const net = new Map<string, Amount>();
	for (const { line, type, amount } of Object.values(file.transactions)) net.set(line, (net.get(line) ?? 0) + (type === 'spent' ? amount : -amount));
	return net;
}

/** Works out every number for one month. */
export function viewMonth({ budget, months }: Books, month: Month): MonthView {
	const ledger = Object.entries(months)
		.filter(([each]) => each <= month)
		.map(([each, { planned, movedBack = {} }]) => ({ month: each, planned, movedBack, net: netSpending(months[each]!) }));
	const current = ledger.find((entry) => entry.month === month);
	const plannedFor = (id: string) => current?.planned[id] ?? 0;
	const spentOn = (id: string) => current?.net.get(id) ?? 0;

	function carriedInto({ id, carryover }: Category): Amount | null {
		if (!carryover || month < carryover.from) return null;
		const earlier = ledger.filter((entry) => entry.month >= carryover.from && entry.month < month);
		return carryover.opening + total(earlier.map((entry) => (entry.planned[id] ?? 0) - (entry.movedBack[id] ?? 0) - (entry.net.get(id) ?? 0)));
	}

	const categories = budget.categories.map((category) => {
		const planned = plannedFor(category.id);
		const spent = spentOn(category.id);
		const carriedIn = carriedInto(category);
		const movedBack = current?.movedBack[category.id] ?? 0;
		// Without carryover, the balance that the moved money came from isn't counted here either.
		const balance = carriedIn === null ? 0 : carriedIn - movedBack;
		const view: CategoryView = { id: category.id, name: category.name, archived: category.archived ?? false, planned, spent, carriedIn, movedBack, left: balance + planned - spent };
		return { category, view };
	});
	const income = budget.income.map(({ id, name, archived = false }): IncomeView => ({ id, name, archived, planned: plannedFor(id), received: 0 - spentOn(id) }));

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

	return {
		month,
		started: current !== undefined,
		leftToBudget: total(income.map(({ planned }) => planned)) - total(categories.map(({ view }) => view.planned - view.movedBack)),
		income: income.filter(({ archived, planned, received }) => !archived || planned || received),
		groups,
	};
}

/** The most that can move back to the budget this month: what was carried in and is still there. */
export const mostToMoveBack = ({ carriedIn, movedBack, left }: CategoryView): Amount => Math.max(0, Math.min(carriedIn ?? 0, left + movedBack));

/** The latest month before this one, whose plan a new month copies. Null when there is none. */
export function planSource({ months }: Books, month: Month): Month | null {
	const before = Object.keys(months).filter((each) => each < month);
	return before.sort().at(-1) ?? null;
}

/**
 * The file a new month starts with: the planned amounts from the latest month before it, without
 * archived lines. A month that has already started comes back unchanged.
 */
export function startMonth(books: Books, month: Month): MonthFile {
	const { budget, months } = books;
	const existing = months[month];
	if (existing) return existing;
	const source = planSource(books, month);
	const before = source ? months[source]!.planned : {};
	const active = [...budget.income, ...budget.categories].filter((line) => !line.archived && before[line.id]);
	return { planned: Object.fromEntries(active.map(({ id }) => [id, before[id]!])), transactions: {} };
}
