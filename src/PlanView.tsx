import type { Item } from './ItemDialog.tsx';
import { MoneyField } from './MoneyField.tsx';
import type { Edit } from './edits.ts';
import type { MonthView } from './math.ts';
import { formatShort } from './words.ts';

interface Props {
	view: MonthView;
	onEdit: (edit: Edit) => void;
	onOpen: (item: Item) => void;
}

/** The month's plan: what comes in, and the job each dollar has. */
export function PlanView({ view, onEdit, onOpen }: Props) {
	const plan = (line: string) => (amount: number) => onEdit({ kind: 'plan', month: view.month, line, amount });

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
								<button type="button" onClick={() => onOpen({ kind: 'income', id: line.id })}>
									{line.name}
									{line.archived && <small>archived</small>}
								</button>
							</th>
							<td>
								<MoneyField label={`Planned for ${line.name}`} value={line.planned} onSave={plan(line.id)} />
							</td>
							<td>{formatShort(line.received)}</td>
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
										<button type="button" onClick={() => onOpen({ kind: 'group', id: group.id })}>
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
										<button type="button" onClick={() => onOpen({ kind: 'category', id: line.id, group: group.id })}>
											{line.name}
											{line.archived ? <small>archived</small> : line.carriedIn !== null && <small>carries over</small>}
										</button>
									</th>
									<td>
										<MoneyField label={`Planned for ${line.name}`} value={line.planned} onSave={plan(line.id)} />
									</td>
									<td className={line.left < 0 ? 'over' : undefined}>{formatShort(line.left)}</td>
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
