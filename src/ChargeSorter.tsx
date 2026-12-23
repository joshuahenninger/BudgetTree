import { useState } from 'react';
import { ItemDialog } from './ItemDialog.tsx';
import { LinePicker, linesFor } from './LinePicker.tsx';
import { applyEdit } from './edits.ts';
import { type Books, UNKNOWN, monthOfDay, orderItemKey } from './files.ts';
import type { BudgetKeeper } from './keeper.ts';
import { viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { type ChargeToSort, itemizeEdit, shortName } from './orders.ts';
import { text } from './text.ts';
import { dayName, thisMonth } from './words.ts';

const words = text.orders;

interface Props {
	books: Books;
	charges: ChargeToSort[];
	device: string;
	keeper: BudgetKeeper;
	/** Called with how many charges were saved. */
	onSave: (count: number) => void;
}

/** Shows what each Amazon charge paid for, and gives each item a category. */
export function ChargeSorter({ books, charges, device, keeper, onSave }: Props) {
	/** The category someone chose for each item, by its key. */
	const [chosen, setChosen] = useState<Record<string, string>>({});
	/** The item that is waiting for its new category, and the month it is in. */
	const [adding, setAdding] = useState<{ key: string; month: string } | null>(null);
	const money = moneyIn(books.budget.currency);
	const views = new Map([...new Set(charges.map(({ transaction }) => monthOfDay(transaction.date)))].map((month) => [month, viewMonth(applyEdit(books, { kind: 'start-month', month }), month, thisMonth())]));
	const linesOf = ({ items, transaction }: ChargeToSort) => items.map((item) => chosen[orderItemKey(item)] ?? (transaction.line === UNKNOWN ? '' : transaction.line));
	const ready = charges.filter((charge) => linesOf(charge).every(Boolean));
	const choose = (key: string, line: string) => setChosen((before) => ({ ...before, [key]: line }));

	function save() {
		for (const charge of ready) keeper.edit(itemizeEdit(charge, linesOf(charge), device));
		onSave(ready.length);
	}

	return (
		<div>
			<h2>{words.toSort(charges.length)}</h2>
			<p className="quiet">{words.toSortHelp}</p>
			<ul className="review">
				{charges.map((charge) => {
					const { id, transaction, items } = charge;
					const month = monthOfDay(transaction.date);
					const lines = linesOf(charge);
					return (
						<li key={id}>
							<div className="what">
								<strong>{transaction.payee}</strong>
								<span className="spent">{money.format(transaction.amount)}</span>
							</div>
							<small>{dayName(transaction.date)}</small>
							{items.map((item, index) => {
								const key = orderItemKey(item);
								return (
									<div key={key} className="item">
										<div className="what">
											<span title={item.name}>{shortName(item.name)}</span>
											{items.length > 1 && <span>{money.format(item.amount)}</span>}
										</div>
										<LinePicker
											label={`${text.transaction.category}: ${shortName(item.name)}`}
											value={lines[index] ?? ''}
											lines={linesFor(views.get(month)!, 'spent', lines[index])}
											money={money}
											onChoose={(line) => choose(key, line)}
											onAdd={books.budget.groups.length ? () => setAdding({ key, month }) : null}
										/>
									</div>
								);
							})}
						</li>
					);
				})}
			</ul>
			<div className="actions">
				<button type="button" className="primary" disabled={!ready.length} onClick={save}>
					{words.save(ready.length)}
				</button>
			</div>
			{adding && (
				<ItemDialog
					books={books}
					month={adding.month}
					item={{ kind: 'category', id: null, group: '' }}
					onEdit={(edit) => {
						keeper.edit(edit);
						if (edit.kind === 'category') choose(adding.key, edit.id);
					}}
					onMove={null}
					onClose={() => setAdding(null)}
				/>
			)}
		</div>
	);
}
