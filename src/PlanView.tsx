import type { Item } from './ItemDialog.tsx';
import { MoneyField } from './MoneyField.tsx';
import type { Movable } from './MoveBar.tsx';
import type { Edit } from './edits.ts';
import type { MonthView } from './math.ts';
import { formatMoney } from './words.ts';

interface Props {
	view: MonthView;
	/** The item being moved, if any. */
	selected: Movable | null;
	onEdit: (edit: Edit) => void;
	onOpen: (item: Item) => void;
}

/** The month's plan: what comes in, and the job each dollar has. */
export function PlanView({ view, selected, onEdit, onOpen }: Props) {
	const plan = (line: string) => (amount: number) => onEdit({ kind: 'plan', month: view.month, line, amount });

	const current = (kind: Movable['kind'], id: string) => (selected?.kind === kind && selected.id === id ? true : undefined);

	return (
		<>
			<table>
				<thead>
					<tr>
						<th scope="col">Income</th>
						<th scope="col">Planned</th>
						<th scope="col">Received</th>
					</tr>
				</thead>
				<tbody>
					{view.income.map((line) => (
						<tr key={line.id}>
							<th scope="row">
								<button type="button" aria-current={current('income', line.id)} onClick={() => onOpen({ kind: 'income', id: line.id })}>
									{line.name}
									{line.archived && <small>archived</small>}
								</button>
							</th>
							<td>
								<MoneyField label={`Planned for ${line.name}`} value={line.planned} onSave={plan(line.id)} />
							</td>
							<td>{formatMoney(line.received)}</td>
						</tr>
					))}
				</tbody>
			</table>
			<button type="button" className="add" onClick={() => onOpen({ kind: 'income', id: null })}>
				Add income
			</button>

			{view.groups.map((group) => (
				<section key={group.id} aria-label={group.name}>
					<table>
						<thead>
							<tr>
								<th scope="col">
									{group.id ? (
										<button type="button" aria-current={current('group', group.id)} onClick={() => onOpen({ kind: 'group', id: group.id })}>
											{group.name}
										</button>
									) : (
										group.name
									)}
								</th>
								<th scope="col">Planned</th>
								<th scope="col">Left</th>
							</tr>
						</thead>
						<tbody>
							{group.categories.map((line) => (
								<tr key={line.id}>
									<th scope="row">
										<button type="button" aria-current={current('category', line.id)} onClick={() => onOpen({ kind: 'category', id: line.id, group: group.id })}>
											{line.name}
											{line.archived ? <small>archived</small> : line.carriedIn !== null && <small>carries over</small>}
										</button>
									</th>
									<td>
										<MoneyField label={`Planned for ${line.name}`} value={line.planned} onSave={plan(line.id)} />
									</td>
									<td className={line.left < 0 ? 'over' : undefined}>{formatMoney(line.left)}</td>
								</tr>
							))}
						</tbody>
					</table>
					{group.id && (
						<button type="button" className="add" onClick={() => onOpen({ kind: 'category', id: null, group: group.id })}>
							Add category
						</button>
					)}
				</section>
			))}
			<button type="button" className="add" onClick={() => onOpen({ kind: 'group', id: null })}>
				Add group
			</button>
		</>
	);
}
