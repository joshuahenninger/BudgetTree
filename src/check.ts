import { ACCOUNTS_FILE, BUDGET_FILE, type Books, type Issue, RULES_FILE, UNKNOWN, bankFile, bankRowKey, monthFile, monthOfDay, monthlyFile, orderFile, orderItemKey, readBooks, ruleKey } from './files.ts';

/** One of each entry that is there more than once. */
function twice<T>(entries: T[], keyOf: (entry: T) => string): T[] {
	const keys = repeated(entries.map(keyOf));
	return [...new Map(entries.filter((each) => keys.has(keyOf(each))).map((each) => [keyOf(each), each])).values()];
}

function repeated(ids: string[]): Set<string> {
	const seen = new Set<string>();
	return new Set(ids.filter((id) => seen.has(id) || !seen.add(id)));
}

/** Finds mistakes that each file alone can't show, such as a transaction in a category that doesn't exist. */
function checkBooks({ budget, months, bank, accounts, orders, rules }: Books): Issue[] {
	const issues: Issue[] = [];
	const income = new Set(budget.income.map(({ id }) => id));
	const categories = new Set(budget.categories.map(({ id }) => id));
	const groups = new Set(budget.groups.map(({ id }) => id));

	for (const id of repeated([...budget.income, ...budget.categories].map((line) => line.id)))
		issues.push({ file: BUDGET_FILE, at: null, message: `More than one income source or category has the id "${id}"` });
	if (income.has(UNKNOWN) || categories.has(UNKNOWN)) issues.push({ file: BUDGET_FILE, at: null, message: `The id "${UNKNOWN}" is only for transactions that have no category yet, so nothing in this file can use it` });
	for (const id of repeated(budget.groups.map((group) => group.id))) issues.push({ file: BUDGET_FILE, at: null, message: `More than one group has the id "${id}"` });
	budget.categories.forEach(({ name, group }, index) => {
		if (!groups.has(group)) issues.push({ file: BUDGET_FILE, at: `categories.${index}.group`, message: `${name} is in the group "${group}", which doesn't exist` });
	});

	const firstMonthWith = new Map<string, string>();
	for (const month of Object.keys(months).sort()) {
		const file = monthFile(month);
		const { planned, movedBack = {}, transactions } = months[month]!;
		for (const id of Object.keys(planned)) {
			if (!income.has(id) && !categories.has(id)) issues.push({ file, at: `planned.${id}`, message: `No income source or category has the id "${id}"` });
		}
		for (const id of Object.keys(movedBack)) {
			if (!categories.has(id)) issues.push({ file, at: `movedBack.${id}`, message: `No category has the id "${id}"` });
		}
		for (const [id, { type, date, line }] of Object.entries(transactions)) {
			const at = `transactions.${id}`;
			if (line !== UNKNOWN && !income.has(line) && !categories.has(line)) issues.push({ file, at: `${at}.line`, message: `No income source or category has the id "${line}"` });
			if (type === 'spent' && income.has(line)) issues.push({ file, at: `${at}.line`, message: `Money spent belongs to a category, and "${line}" is an income source` });
			if (!date.startsWith(`${month}-`)) issues.push({ file, at: `${at}.date`, message: `${date} belongs in another month's file` });
			const first = firstMonthWith.get(id);
			if (first) issues.push({ file, at, message: `This transaction is in ${monthFile(first)} too` });
			else firstMonthWith.set(id, month);
		}
	}

	for (const id of repeated(accounts.map((account) => account.id))) issues.push({ file: ACCOUNTS_FILE, at: null, message: `More than one account has the id "${id}"` });
	const ruled = new Set<string>();
	rules.forEach((rule, index) => {
		if (!categories.has(rule.line)) issues.push({ file: RULES_FILE, at: `rules.${index}.line`, message: `No category has the id "${rule.line}"` });
		if (ruled.has(ruleKey(rule))) issues.push({ file: RULES_FILE, at: `rules.${index}`, message: `Another rule is for the same amount from ${rule.payee}` });
		ruled.add(ruleKey(rule));
	});
	for (const row of twice(bank, bankRowKey))
		issues.push({ file: bankFile(monthOfDay(row.date)), at: null, message: `The row "${row.text}" from ${row.date} is recorded twice. A second purchase that looks the same has "copy": 2` });
	for (const item of twice(orders, orderItemKey))
		issues.push({ file: orderFile(monthOfDay(item.date)), at: null, message: `The item "${item.name}" from ${item.date} is recorded twice. A second one that looks the same has "copy": 2` });
	return issues;
}

/** Finds everything wrong in a budget's files, given by path. */
export function checkFiles(files: Record<string, string>): Issue[] {
	const result = readBooks(files);
	const misnamed = Object.keys(files)
		.filter((path) => /^(months|bank|orders)\//.test(path) && !monthlyFile(path) && path !== ACCOUNTS_FILE)
		.map((file) => ({ file, at: null, message: 'BudgetTree skips this file. A monthly file is named like months/2026-12.json, bank/2026-12.json, or orders/2026-12.json' }));
	return [...misnamed, ...('issues' in result ? result.issues : checkBooks(result.books))];
}
