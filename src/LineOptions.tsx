import type { Transaction } from './files.ts';
import type { IncomeView, MonthView } from './math.ts';
import type { Money } from './money.ts';
import { text } from './text.ts';

export type Lines = Pick<MonthView, 'income' | 'groups'>;

/** The income sources and categories that a transaction can go to. An archived one is there only when it is `kept`. */
export function linesFor({ income, groups }: MonthView, type: Transaction['type'], kept?: string): Lines {
	const offered = <T extends { id: string; archived: boolean }>(lines: T[]) => lines.filter((line) => !line.archived || line.id === kept);
	return {
		income: type === 'received' ? offered(income) : [],
		groups: groups.map((group) => ({ ...group, categories: offered(group.categories) })).filter(({ categories }) => categories.length),
	};
}

/** The choices for a category field, with what each one has left or expects. */
export function LineOptions({ income, groups, money }: Lines & { money: Money }) {
	const nameOf = ({ name, planned, received }: IncomeView) => {
		if (received) return text.transaction.incomeReceived(name, money.format(received));
		return planned ? text.transaction.incomeExpected(name, money.format(planned)) : name;
	};
	return (
		<>
			{income.length > 0 && (
				<optgroup label={text.income}>
					{income.map((each) => (
						<option key={each.id} value={each.id}>
							{nameOf(each)}
						</option>
					))}
				</optgroup>
			)}
			{groups.map((group) => (
				<optgroup key={group.id} label={group.id ? group.name : text.plan.other}>
					{group.categories.map((each) => (
						<option key={each.id} value={each.id}>
							{text.transaction.categoryLeft(each.name, money.format(each.left))}
						</option>
					))}
				</optgroup>
			))}
		</>
	);
}
