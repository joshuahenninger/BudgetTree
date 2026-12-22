import { useEffect, useRef } from 'react';
import type { Edit } from './edits.ts';
import type { MonthView } from './math.ts';
import { text } from './text.ts';

/** Something on the budget that has a place in a list. */
export interface Movable {
	kind: 'income' | 'group' | 'category';
	id: string;
}

interface Props {
	view: MonthView;
	item: Movable;
	onEdit: (edit: Edit) => void;
	onDone: () => void;
}

const LIST = { income: 'income', group: 'groups', category: 'categories' } as const;

/** The list that shows the item, in order. */
function listOf({ income, groups }: MonthView, { kind, id }: Movable): { id: string; name: string }[] {
	if (kind === 'income') return income;
	if (kind === 'group') return groups.filter((group) => group.id);
	return groups.find(({ categories }) => categories.some((category) => category.id === id))?.categories ?? [];
}

const focusSelected = () => document.querySelector<HTMLElement>('th [aria-current]')?.focus();

/**
 * Moves one item up or down its list. The buttons stay in one place, so tapping the same spot again
 * moves the same item again.
 */
export function MoveBar({ view, item, onEdit, onDone }: Props) {
	const list = listOf(view, item);
	const place = list.findIndex(({ id }) => id === item.id);
	const up = useRef<HTMLButtonElement>(null);

	useEffect(() => up.current?.focus(), []);
	useEffect(() => {
		document.querySelector('th [aria-current]')?.scrollIntoView({ block: 'nearest' });
	}, [item.kind, item.id, place]);

	/** A button for a move that isn't possible stays focusable, so the keyboard doesn't lose its place. */
	const move = (possible: boolean, before: string | null) => ({
		type: 'button' as const,
		'aria-disabled': !possible,
		onClick: () => possible && onEdit({ kind: 'move', list: LIST[item.kind], id: item.id, before }),
	});

	return (
		<div className="move" role="group" aria-label={text.move.move}>
			<p role="status">
				<strong>{list[place]?.name}</strong>
				<small>{text.move.place(place + 1, list.length)}</small>
			</p>
			<button ref={up} aria-label={text.move.up} {...move(place > 0, list[place - 1]?.id ?? null)}>
				↑
			</button>
			<button aria-label={text.move.down} {...move(place >= 0 && place < list.length - 1, list[place + 2]?.id ?? null)}>
				↓
			</button>
			<button
				type="button"
				className="primary"
				onClick={() => {
					focusSelected();
					onDone();
				}}
			>
				{text.move.done}
			</button>
		</div>
	);
}
