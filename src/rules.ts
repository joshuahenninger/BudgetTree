// Decides which category an exact amount from a payee gets, when to ask about a new rule for one, and what changing one does.
import { type Edit, applyEdit, editTime } from './edits.ts';
import { type Books, type Month, type Rule, type Transaction, UNKNOWN, ruleKey } from './files.ts';

/** What a person can answer, and what comes of it. */
export interface Answer {
	/** The rules to save. */
	rules: Rule[];
	/** The category that the payee's other amounts get from then on, or null when a person chooses each time. */
	others: string | null;
}

export interface Question {
	payee: string;
	/** The rule that this amount already has, or null when the question is about a new one. */
	current: Rule | null;
	answers: Answer[];
}

const activeCategories = ({ budget }: Books) => new Set(budget.categories.filter(({ archived }) => !archived).map(({ id }) => id));

/** The category for each amount that has a rule, by `ruleKey`. A rule for an archived category rests until it is back. */
export function activeRules(books: Books): Map<string, string> {
	const categories = activeCategories(books);
	return new Map(books.rules.filter(({ line }) => categories.has(line)).map((rule) => [ruleKey(rule), rule.line]));
}

/** The transactions that decide the payee's usual category, with the last one first. An amount with a rule isn't one. */
function usualTransactions(books: Books, type: Transaction['type'], payee: string): Transaction[] {
	const name = payee.trim().toLowerCase();
	const rules = activeRules(books);
	const time = ({ date, edited }: Transaction) => `${date} ${edited}`;
	return Object.values(books.months)
		.flatMap(({ transactions }) => Object.values(transactions))
		.filter((each) => each.type === type && each.payee.toLowerCase() === name && each.line !== UNKNOWN && !rules.has(ruleKey(each)))
		.reverse()
		.sort((a, b) => time(b).localeCompare(time(a)));
}

/**
 * The question to ask before this transaction is saved, or null when there is nothing to ask.
 *
 * There is one when the transaction goes against the category that the app would give it, and its
 * amount can tell it apart from the payee's others.
 */
export function questionFor(books: Books, id: string, transaction: Transaction): Question | null {
	const categories = activeCategories(books);
	const { type, amount, line } = transaction;
	const payee = transaction.payee.trim();
	if (!categories.has(line)) return null;

	const before = applyEdit(books, { kind: 'delete-transaction', id });
	const after = applyEdit(before, { kind: 'transaction', id, transaction });
	const answer = (...rules: Rule[]): Answer => {
		const [last] = usualTransactions(rules.reduce((each, rule) => applyEdit(each, { kind: 'rule', rule }), after), type, payee);
		return { rules, others: last && categories.has(last.line) ? last.line : null };
	};
	const rule: Rule = { payee, type, amount, line };

	const ruled = activeRules(before).get(ruleKey(rule));
	if (ruled) return ruled === line ? null : { payee, current: { ...rule, line: ruled }, answers: [answer(rule)] };

	const past = usualTransactions(before, type, payee);
	const usual = past[0]?.line;
	if (!usual || usual === line || !categories.has(usual)) return null;
	const [first, ...more] = new Set(past.filter((each) => each.line === usual).map((each) => each.amount));
	if (!first || more.length) return { payee, current: null, answers: [answer(rule)] };
	if (first === amount) return null;
	const earlier: Rule = { ...rule, amount: first, line: usual };
	return { payee, current: null, answers: [answer(earlier), answer(rule), answer(earlier, rule)] };
}

const isSameRule = (a: Rule, b: Rule) => ruleKey(a) === ruleKey(b);

/** The other rule that saving this one takes the place of, or null when there is none. `before` is the rule as it was, or null for a new one. */
export function replacedBy({ rules }: Books, before: Rule | null, rule: Rule): Rule | null {
	if (before && isSameRule(before, rule)) return null;
	return rules.find((each) => isSameRule(each, rule)) ?? null;
}

/** The month's transactions that the rule covers and that are somewhere else, by id, with the first day first. There are none while its category is archived. */
export function strayTransactions(books: Books, rule: Rule, month: Month): [id: string, transaction: Transaction][] {
	if (!activeCategories(books).has(rule.line)) return [];
	return Object.entries(books.months[month]?.transactions ?? {})
		.filter(([, each]) => ruleKey(each) === ruleKey(rule) && each.line !== rule.line)
		.sort(([, a], [, b]) => a.date.localeCompare(b.date));
}

/** The edits that save a rule in place of `before`, which is null for a new one, and move these transactions to its category. */
export function ruleEdits(before: Rule | null, rule: Rule, moving: [id: string, transaction: Transaction][]): Edit[] {
	return [
		...(before && !isSameRule(before, rule) ? [{ kind: 'delete-rule', rule: before } as const] : []),
		{ kind: 'rule', rule },
		...moving.map(([id, transaction]) => ({ kind: 'transaction', id, transaction: { ...transaction, line: rule.line, edited: editTime(transaction) } }) as const),
	];
}
