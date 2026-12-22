import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type Edit, hasHistory, newId } from './edits.ts';
import type { Books, Month } from './files.ts';
import { formatShort, monthName, parseMoney } from './words.ts';

/** What the dialog is for. A null id adds a new one. */
export type Item = { kind: 'income'; id: string | null } | { kind: 'group'; id: string | null } | { kind: 'category'; id: string | null; group: string };

interface Props {
	books: Books;
	month: Month;
	item: Item;
	onEdit: (edit: Edit) => void;
	onClose: () => void;
}

const NOUN = { income: 'income', group: 'group', category: 'category' } as const;

export function ItemDialog({ books, month, item, onEdit, onClose }: Props) {
	const { income, groups, categories } = books.budget;
	const category = item.kind === 'category' ? categories.find(({ id }) => id === item.id) : undefined;
	const existing = category ?? (item.kind === 'income' ? income : item.kind === 'group' ? groups : []).find(({ id }) => id === item.id);
	const archived = existing !== undefined && 'archived' in existing && existing.archived === true;

	const dialog = useRef<HTMLDialogElement>(null);
	const [name, setName] = useState(existing?.name ?? '');
	const [group, setGroup] = useState(category?.group ?? (item.kind === 'category' ? item.group : ''));
	const [carries, setCarries] = useState(category?.carryover !== undefined);
	const [opening, setOpening] = useState(formatShort(category?.carryover?.opening ?? 0));
	const openingAmount = parseMoney(opening);
	const carryFrom = category?.carryover?.from ?? month;

	const title = useRef<HTMLHeadingElement>(null);

	useEffect(() => {
		dialog.current?.showModal();
		// A focused text field opens a phone's keyboard, so only a new item starts in one.
		if (existing) title.current?.focus();
	}, []);

	function finish(edit?: Edit) {
		if (edit) onEdit(edit);
		dialog.current?.close();
	}

	function submit(event: FormEvent) {
		event.preventDefault();
		const id = existing?.id ?? newId();
		const renamed = name.trim() === existing?.name ? {} : { name: name.trim() };
		if (item.kind !== 'category') return finish({ kind: item.kind, id, change: renamed });
		if (carries && openingAmount === null) return;
		const before = category?.carryover;
		const carryover = carries ? { from: carryFrom, opening: openingAmount ?? 0 } : null;
		const sameCarryover = carryover?.from === before?.from && carryover?.opening === before?.opening;
		finish({ kind: 'category', id, change: { ...renamed, ...(group === category?.group ? {} : { group }), ...(sameCarryover ? {} : { carryover }) } });
	}

	const inUse = existing !== undefined && (hasHistory(books, existing.id) || categories.some((each) => each.group === existing.id));

	return (
		<dialog ref={dialog} onClose={onClose} aria-labelledby="item-title">
			<form onSubmit={submit}>
				<h2 id="item-title" ref={title} tabIndex={existing ? -1 : undefined}>{existing ? existing.name : `New ${NOUN[item.kind]}`}</h2>
				<label>
					Name
					<input name="name" value={name} onChange={(event) => setName(event.currentTarget.value)} maxLength={60} autoComplete="off" required />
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
					</>
				)}

				<div className="actions">
					<button type="submit" className="primary">
						{existing ? 'Save' : 'Add'}
					</button>
					<button type="button" onClick={() => finish()}>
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
		</dialog>
	);
}
