import { type FormEvent, useRef, useState } from 'react';
import type { Movable } from './MoveBar.tsx';
import { Sheet } from './Sheet.tsx';
import { type Edit, hasHistory, newId } from './edits.ts';
import type { Books, Month } from './files.ts';
import { carriesFrom, mostToMoveBack, viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { text } from './text.ts';
import { monthName, thisMonth } from './words.ts';

/** What the dialog is for. A null id adds a new one. With an empty group, a new category asks only for its name and group. */
export type Item = { kind: 'income'; id: string | null } | { kind: 'group'; id: string | null } | { kind: 'category'; id: string | null; group: string };

interface Props {
	books: Books;
	month: Month;
	item: Item;
	onEdit: (edit: Edit) => void;
	/** Starts moving the item up and down its list. Null when the month has no list to move it in. */
	onMove: ((item: Movable) => void) | null;
	onClose: () => void;
}

const NEW = { income: text.item.newIncome, group: text.item.newGroup, category: text.item.newCategory };

export function ItemDialog({ books, month, item, onEdit, onMove, onClose }: Props) {
	const { currency, income, groups, categories } = books.budget;
	const money = moneyIn(currency);
	const category = item.kind === 'category' ? categories.find(({ id }) => id === item.id) : undefined;
	const existing = category ?? (item.kind === 'income' ? income : item.kind === 'group' ? groups : []).find(({ id }) => id === item.id);
	const archived = existing !== undefined && 'archived' in existing && existing.archived === true;

	const isQuick = item.kind === 'category' && !item.group;
	const [name, setName] = useState(existing?.name ?? '');
	const [group, setGroup] = useState(category?.group ?? (item.kind === 'category' ? item.group : ''));
	const since = carriesFrom(books.budget, month);
	const carryover = category?.carryover && category.carryover.from >= since ? category.carryover : undefined;
	const openingBefore = carryover?.opening ?? 0;
	const [opening, setOpening] = useState(money.format(openingBefore));
	const openingAmount = money.parse(opening);
	const firstMonth = [month, ...(category ? Object.keys(books.months).filter((each) => each >= since) : [])].sort()[0]!;
	const openingFrom = carryover?.from ?? firstMonth;

	const line = viewMonth(books, month, thisMonth())
		.groups.flatMap(({ categories: lines }) => lines)
		.find(({ id }) => id === category?.id);
	const movedBefore = line?.movedBack ?? 0;
	const most = line ? mostToMoveBack(line) : 0;
	const canMoveBack = most > 0 || movedBefore > 0;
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
		if (openingAmount === null) return;
		if (movedWrong) return movedField.current?.focus();
		const change = {
			...renamed,
			...(group === category?.group ? {} : { group }),
			...(openingAmount === openingBefore ? {} : { carryover: { from: openingFrom, opening: openingAmount } }),
		};
		const moves = canMoveBack && movedAmount !== null && movedAmount !== movedBefore;
		finish(
			...(Object.keys(change).length ? [{ kind: 'category', id, change } as const] : []),
			...(moves ? [{ kind: 'move-back', month, line: id, amount: movedAmount } as const] : []),
		);
	}

	const inUse = existing !== undefined && (hasHistory(books, existing.id) || categories.some((each) => each.group === existing.id));

	return (
		<Sheet title={existing ? existing.name : NEW[item.kind]} focus={existing ? 'h2' : 'input'} onClose={onClose}>
			<form onSubmit={submit}>
				{existing && !archived && onMove && (
					<div className="choices">
						<button type="button" onClick={() => onMove({ kind: item.kind, id: existing.id })}>
							{text.item.moveUpOrDown}
						</button>
					</div>
				)}
				<label>
					{text.item.name}
					<input name="name" value={name} onChange={(event) => setName(event.currentTarget.value)} maxLength={60} autoComplete="off" pattern=".*\S.*" required />
					{item.kind === 'income' && <small>{text.item.incomeHelp}</small>}
				</label>

				{item.kind === 'category' && (
					<>
						<label>
							{text.item.group}
							<select name="group" value={group} required onChange={(event) => setGroup(event.currentTarget.value)}>
								{!group && (
									<option value="" disabled>
										{text.item.chooseGroup}
									</option>
								)}
								{groups.map(({ id, name: groupName }) => (
									<option key={id} value={id}>
										{groupName}
									</option>
								))}
							</select>
						</label>
						{!isQuick && (
							<label>
								{text.item.savedBefore(monthName(openingFrom))}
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
								{text.item.moveBack(monthName(month))}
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
									{text.item.moveBackHelp(money.format(most))}
								</small>
							</label>
						)}
					</>
				)}

				<div className="actions">
					<button type="submit" className="primary">
						{existing ? text.save : text.add}
					</button>
					<button type="button" onClick={onClose}>
						{text.cancel}
					</button>
					{existing && !inUse && (
						<button type="button" className="danger" onClick={() => finish({ kind: 'delete', id: existing.id })}>
							{text.delete}
						</button>
					)}
					{existing && inUse && item.kind !== 'group' && (
						<button type="button" className="danger" onClick={() => finish({ kind: item.kind, id: existing.id, change: { archived: !archived } })}>
							{archived ? text.item.bringBack : text.item.archive}
						</button>
					)}
				</div>
				{existing && inUse && !archived && item.kind !== 'group' && <p className="quiet">{category ? text.item.archiveCategoryHelp : text.item.archiveHelp}</p>}
				{existing && inUse && item.kind === 'group' && <p className="quiet">{text.item.groupInUse}</p>}
			</form>
		</Sheet>
	);
}
