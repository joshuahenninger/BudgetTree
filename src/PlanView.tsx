import { type CSSProperties, useSyncExternalStore } from 'react';
import type { Item } from './ItemDialog.tsx';
import { MoneyField } from './MoneyField.tsx';
import type { Movable } from './MoveBar.tsx';
import type { Edit } from './edits.ts';
import { type CategoryView, type IncomeView, type MonthView, canMatchSpent } from './math.ts';
import type { Money } from './money.ts';
import { text } from './text.ts';

interface Props {
	view: MonthView;
	money: Money;
	/** The item being moved, if any. */
	selected: Movable | null;
	onEdit: (edit: Edit) => void;
	/** Changes the category's plan to what was spent. */
	onMatchSpent: (line: CategoryView) => void;
	onOpen: (item: Item) => void;
}

const NARROW = /[\s.,'’٫٬\u200E\u200F\u061C]/;
const LETTER = /\p{L}/u;

/** About how wide the longest amount is, in rem. Currencies differ too much for one column width. */
const widthOf = (amounts: string[]) =>
	Math.max(...amounts.map((text) => [...text].reduce((width, character) => width + (NARROW.test(character) ? 0.3 : LETTER.test(character) ? 0.7 : 0.62), 0)));

/**
 * Matches screens where a name as long as "Groceries" doesn't fit beside two amounts this wide.
 * The sizes are the ones in styles.css, first for the smallest phones and then for the rest.
 */
function tooNarrow(planned: number, result: number): string {
	const smallest = Math.max(5.75, planned + 1) + Math.max(5, result * 0.875 + 0.8) + 7.3;
	const others = Math.max(6.25, planned + 1.4) + Math.max(5.5, result + 1.1) + 8.2;
	return `(max-width: ${smallest}rem), (min-width: 22.01rem) and (max-width: ${others}rem)`;
}

function useMedia(query: string): boolean {
	return useSyncExternalStore(
		(onChange) => {
			const media = matchMedia(query);
			media.addEventListener('change', onChange);
			return () => media.removeEventListener('change', onChange);
		},
		() => matchMedia(query).matches,
	);
}

/** The month's plan: what comes in, and the job each part of it has. */
export function PlanView({ view, money, selected, onEdit, onMatchSpent, onOpen }: Props) {
	const plan = (line: string) => (amount: number) => onEdit({ kind: 'plan', month: view.month, line, amount });

	const current = (kind: Movable['kind'], id: string) => (selected?.kind === kind && selected.id === id ? true : undefined);

	function tag({ archived, movedBack, carriedIn }: CategoryView): string | null {
		if (archived) return text.plan.archivedCategory;
		if (movedBack) return text.plan.movedBack(money.format(movedBack));
		return carriedIn ? text.plan.carriedIn(money.format(carriedIn)) : null;
	}

	function incomeTag({ archived, planned, counted }: IncomeView): string | null {
		if (archived) return text.plan.archivedIncome;
		if (counted === planned) return null;
		return counted > planned ? text.plan.extra(money.format(counted - planned)) : text.plan.short(money.format(planned - counted));
	}

	const categories = view.groups.flatMap((group) => group.categories);
	const planned = widthOf([0, ...[...view.income, ...categories].map((line) => line.planned)].map(money.format));
	const result = widthOf([...view.income.map((line) => line.received), ...categories.map((line) => line.left), 0].map(money.format));
	const stacked = useMedia(tooNarrow(planned, result));
	const columns = { '--planned': `${planned}rem`, '--result': `${result}rem` } as CSSProperties;

	return (
		<div className="plan" style={columns} data-stacked={stacked || undefined}>
			<table>
				<thead>
					<tr>
						<th scope="col">{text.income}</th>
						<th scope="col">{text.planned}</th>
						<th scope="col">{text.received}</th>
					</tr>
				</thead>
				<tbody>
					{view.income.map((line) => (
						<tr key={line.id}>
							<th scope="row">
								<button type="button" aria-current={current('income', line.id)} onClick={() => onOpen({ kind: 'income', id: line.id })}>
									{line.name}
									{incomeTag(line) && <small>{incomeTag(line)}</small>}
								</button>
							</th>
							<td>
								<MoneyField money={money} label={text.plan.plannedFor(line.name)} value={line.planned} onSave={plan(line.id)} />
							</td>
							<td>{money.format(line.received)}</td>
						</tr>
					))}
				</tbody>
			</table>
			<button type="button" className="add" onClick={() => onOpen({ kind: 'income', id: null })}>
				{text.plan.addIncome}
			</button>

			{view.groups.map((group) => (
				<section key={group.id} aria-label={group.id ? group.name : text.plan.other}>
					<table>
						<thead>
							<tr>
								<th scope="col">
									{group.id ? (
										<button type="button" aria-current={current('group', group.id)} onClick={() => onOpen({ kind: 'group', id: group.id })}>
											{group.name}
										</button>
									) : (
										text.plan.other
									)}
								</th>
								<th scope="col">{text.planned}</th>
								<th scope="col">{text.left}</th>
							</tr>
						</thead>
						<tbody>
							{group.categories.map((line) => (
								<tr key={line.id}>
									<th scope="row">
										<button type="button" aria-current={current('category', line.id)} onClick={() => onOpen({ kind: 'category', id: line.id, group: group.id })}>
											{line.name}
											{tag(line) && <small>{tag(line)}</small>}
										</button>
									</th>
									<td>
										<MoneyField
											money={money}
											label={text.plan.plannedFor(line.name)}
											value={line.planned}
											onSave={plan(line.id)}
											offer={canMatchSpent(line) ? { label: text.plan.matchSpent(money.format(line.spent)), onAccept: () => onMatchSpent(line) } : null}
										/>
									</td>
									<td className={line.left < 0 ? 'over' : undefined}>{money.format(line.left)}</td>
								</tr>
							))}
						</tbody>
					</table>
					{group.id && (
						<button type="button" className="add" onClick={() => onOpen({ kind: 'category', id: null, group: group.id })}>
							{text.plan.addCategory}
						</button>
					)}
				</section>
			))}
			<button type="button" className="add" onClick={() => onOpen({ kind: 'group', id: null })}>
				{text.plan.addGroup}
			</button>
		</div>
	);
}
