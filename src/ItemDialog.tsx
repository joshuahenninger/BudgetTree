import { type FormEvent, useRef, useState } from 'react';
import type { Movable } from './MoveBar.tsx';
import { Sheet } from './Sheet.tsx';
import { type Edit, hasHistory, newId } from './edits.ts';
import type { Books, Month } from './files.ts';
import { mostToMoveBack, viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { monthName } from './words.ts';

/** What the dialog is for. A null id adds a new one. */
export type Item = { kind: 'income'; id: string | null } | { kind: 'group'; id: string | null } | { kind: 'category'; id: string | null; group: string };

interface Props {
	books: Books;
	month: Month;
	item: Item;
	onEdit: (edit: Edit) => void;
	/** Shows a category's or income source's transactions. */
	onShow: (line: string) => void;
	/** Starts moving the item up and down its list. */
	onMove: (item: Movable) => void;
	onClose: () => void;
}

const NOUN = { income: 'income', group: 'group', category: 'category' } as const;

export function ItemDialog({ books, month, item, onEdit, onShow, onMove, onClose }: Props) {
	const { currency, income, groups, categories } = books.budget;
	const money = moneyIn(currency);
	const category = item.kind === 'category' ? categories.find(({ id }) => id === item.id) : undefined;
	const existing = category ?? (item.kind === 'income' ? income : item.kind === 'group' ? groups : []).find(({ id }) => id === item.id);
	const archived = existing !== undefined && 'archived' in existing && existing.archived === true;

	const [name, setName] = useState(existing?.name ?? '');
	const [group, setGroup] = useState(category?.group ?? (item.kind === 'category' ? item.group : ''));
	const [carries, setCarries] = useState(category?.carryover !== undefined);
	const [opening, setOpening] = useState(money.format(category?.carryover?.opening ?? 0));
	const openingAmount = money.parse(opening);
	const carryFrom = category?.carryover?.from ?? month;

	const line = viewMonth(books, month)
		.groups.flatMap(({ categories: lines }) => lines)
		.find(({ id }) => id === category?.id);
	const movedBefore = line?.movedBack ?? 0;
	const most = line ? mostToMoveBack(line) : 0;
	const canMoveBack = carries && (most > 0 || movedBefore > 0);
	const [moved, setMoved] = useState(money.format(movedBefore));
	const movedAmount = money.parse(moved);
	const movedWrong = canMoveBack && (movedAmount === null || (movedAmount !== movedBefore && movedAmount > most));
	const movedField = useRef<HTMLInputElement>(null);

	function finish(...edits: Edit[]) {
		edits.forEach(onEdit);
		onClose();
	}

	function submit(event: FormEvent) {
		event.preventDefault();
		if (!name.trim()) return;
		const id = existing?.id ?? newId();
		const renamed = name.trim() === existing?.name ? {} : { name: name.trim() };
		if (item.kind !== 'category') return finish({ kind: item.kind, id, change: renamed });
		if (carries && openingAmount === null) return;
		if (movedWrong) return movedField.current?.focus();
		const before = category?.carryover;
		const carryover = carries ? { from: carryFrom, opening: openingAmount ?? 0 } : null;
		const sameCarryover = carryover?.from === before?.from && carryover?.opening === before?.opening;
		const change = { ...renamed, ...(group === category?.group ? {} : { group }), ...(sameCarryover ? {} : { carryover }) };
		const moves = canMoveBack && movedAmount !== null && movedAmount !== movedBefore;
		finish(
			...(Object.keys(change).length ? [{ kind: 'category', id, change } as const] : []),
			...(moves ? [{ kind: 'move-back', month, line: id, amount: movedAmount } as const] : []),
		);
	}

	const inUse = existing !== undefined && (hasHistory(books, existing.id) || categories.some((each) => each.group === existing.id));

	return (
		<Sheet title={existing ? existing.name : `New ${NOUN[item.kind]}`} typing={!existing} onClose={onClose}>
			<form onSubmit={submit}>
				{existing && (
					<div className="choices">
						{item.kind !== 'group' && (
							<button type="button" onClick={() => onShow(existing.id)}>
								See its transactions
							</button>
						)}
						{!archived && (
							<button type="button" onClick={() => onMove({ kind: item.kind, id: existing.id })}>
								Move up or down
							</button>
						)}
					</div>
				)}
				<label>
					Name
					<input name="name" value={name} onChange={(event) => setName(event.currentTarget.value)} maxLength={60} autoComplete="off" pattern=".*\S.*" required />
				</label>

				{item.kind === 'category' && (
					<>
						<label>
							Group
							<select name="group" value={group} onChange={(event) => setGroup(event.currentTarget.value)}>
								{groups.map(({ id, name: groupName }) => (
									<option key={id} value={id}>
										{groupName}
									</option>
								))}
							</select>
						</label>
						<label className="check">
							<input type="checkbox" checked={carries} onChange={(event) => setCarries(event.currentTarget.checked)} />
							<span>
								Carry the balance to the next month
								<small>For things you save toward, such as Christmas or car repairs.</small>
							</span>
						</label>
						{carries && (
							<label>
								Already saved before {monthName(carryFrom)}
								<input
									name="opening"
									value={opening}
									aria-invalid={openingAmount === null}
									inputMode="decimal"
									autoComplete="off"
									onFocus={(event) => event.currentTarget.select()}
									onChange={(event) => setOpening(event.currentTarget.value)}
								/>
							</label>
						)}
						{canMoveBack && (
							<label>
								Move back to your budget in {monthName(month)}
								<input
									ref={movedField}
									name="moved"
									value={moved}
									aria-invalid={movedWrong}
									aria-describedby="moved-help"
									inputMode="decimal"
									autoComplete="off"
									onFocus={(event) => event.currentTarget.select()}
									onChange={(event) => setMoved(event.currentTarget.value)}
								/>
								<small id="moved-help" className={movedWrong ? 'over' : undefined}>
									Up to {money.format(most)}. It adds to Left to budget, so you can give it another job.
								</small>
							</label>
						)}
					</>
				)}

				<div className="actions">
					<button type="submit" className="primary">
						{existing ? 'Save' : 'Add'}
					</button>
					<button type="button" onClick={onClose}>
						Cancel
					</button>
					{existing && !inUse && (
						<button type="button" className="danger" onClick={() => finish({ kind: 'delete', id: existing.id })}>
							Delete
						</button>
					)}
					{existing && inUse && item.kind !== 'group' && (
						<button type="button" className="danger" onClick={() => finish({ kind: item.kind, id: existing.id, change: { archived: !archived } })}>
							{archived ? 'Bring back' : 'Archive'}
						</button>
					)}
				</div>
				{existing && inUse && !archived && item.kind !== 'group' && <p className="quiet">Archiving hides it from new months. Months that used it don't change.</p>}
				{existing && inUse && item.kind === 'group' && <p className="quiet">To delete this group, move its categories to another one first.</p>}
			</form>
		</Sheet>
	);
}
