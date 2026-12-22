// The budget math. Pure: the app, the commands, and the tests all get their numbers here.
import type { Books, Category, Cents, Month, MonthFile } from './files.ts';

export interface IncomeView {
	id: string;
	name: string;
	planned: Cents;
	received: Cents;
}

export interface CategoryView {
	id: string;
	name: string;
	planned: Cents;
	/** What was spent, less any refunds. */
	spent: Cents;
	/** The balance from last month, or null when the category starts each month fresh. */
	carriedIn: Cents | null;
	left: Cents;
}

export interface MonthView {
	month: Month;
	/** False when the month has no file yet. */
	started: boolean;
	leftToBudget: Cents;
	income: IncomeView[];
	groups: { id: string; name: string; categories: CategoryView[] }[];
}

const total = (amounts: Cents[]) => amounts.reduce((sum, amount) => sum + amount, 0);

/** Money out less money in, by line. */
function netSpending(file: MonthFile): Map<string, Cents> {
	const net = new Map<string, Cents>();
	for (const { line, type, amount } of Object.values(file.transactions)) net.set(line, (net.get(line) ?? 0) + (type === 'spent' ? amount : -amount));
	return net;
}

/** Works out every number for one month. */
export function viewMonth({ budget, months }: Books, month: Month): MonthView {
	const ledger = Object.entries(months)
		.filter(([each]) => each <= month)
		.map(([each, { planned }]) => ({ month: each, planned, net: netSpending(months[each]!) }));
	const current = ledger.find((entry) => entry.month === month);
	const plannedFor = (id: string) => current?.planned[id] ?? 0;
	const spentOn = (id: string) => current?.net.get(id) ?? 0;

	function carriedInto({ id, carryover }: Category): Cents | null {
		if (!carryover || month < carryover.from) return null;
		const earlier = ledger.filter((entry) => entry.month >= carryover.from && entry.month < month);
		return carryover.opening + total(earlier.map((entry) => (entry.planned[id] ?? 0) - (entry.net.get(id) ?? 0)));
	}

	const categories = budget.categories.map((category) => {
		const planned = plannedFor(category.id);
		const spent = spentOn(category.id);
		const carriedIn = carriedInto(category);
		const view: CategoryView = { id: category.id, name: category.name, planned, spent, carriedIn, left: (carriedIn ?? 0) + planned - spent };
		return { category, view };
	});
	const income = budget.income.map(({ id, name, archived }) => ({ archived, view: { id, name, planned: plannedFor(id), received: 0 - spentOn(id) } }));

	// An archived line still shows in a month where it holds money, so the visible numbers add up.
	const shownIn = (inGroup: (group: string) => boolean) =>
		categories
			.filter(({ category, view }) => inGroup(category.group) && (!category.archived || view.planned || view.spent || view.left))
			.map(({ view }) => view);

	const groups = budget.groups.map(({ id, name }) => ({ id, name, categories: shownIn((group) => group === id) }));
	// Two devices can delete a group and add to it at the same time. Its categories stay visible here.
	const known = new Set(budget.groups.map(({ id }) => id));
	const lost = shownIn((group) => !known.has(group));
	if (lost.length) groups.push({ id: '', name: 'Other', categories: lost });

	return {
		month,
		started: current !== undefined,
		leftToBudget: total(income.map(({ view }) => view.planned)) - total(categories.map(({ view }) => view.planned)),
		income: income.filter(({ archived, view }) => !archived || view.planned || view.received).map(({ view }) => view),
		groups,
	};
}

/**
 * The file a new month starts with: the planned amounts from the latest month before it, without
 * archived lines. A month that has already started comes back unchanged.
 */
export function startMonth({ budget, months }: Books, month: Month): MonthFile {
	const existing = months[month];
	if (existing) return existing;
	const latest = Object.keys(months)
		.filter((each) => each < month)
		.sort()
		.at(-1);
	const before = latest ? months[latest]!.planned : {};
	const active = [...budget.income, ...budget.categories].filter((line) => !line.archived && before[line.id]);
	return { planned: Object.fromEntries(active.map(({ id }) => [id, before[id]!])), transactions: {} };
}
