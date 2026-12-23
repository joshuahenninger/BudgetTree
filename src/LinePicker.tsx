import { type KeyboardEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from './Sheet.tsx';
import { type Transaction, UNKNOWN } from './files.ts';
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

export interface Option {
	value: string;
	name: string;
	/** What it has left or expects. */
	amount?: string | undefined;
	isOver?: boolean;
}

interface Props {
	/** Says what the choice is for, to someone who can't see the page. */
	label: string;
	/** The id of the chosen line, the value of an extra option, or an empty string before anything is chosen. */
	value: string;
	lines: Lines;
	money: Money;
	/** Choices that go before the others. */
	extra?: Option[];
	isInvalid?: boolean;
	onChoose: (value: string) => void;
	/** Makes a new category. Null when the budget has no group to put one in. */
	onAdd: (() => void) | null;
}

function amountOf({ planned, received }: IncomeView, money: Money): string | undefined {
	if (received) return text.list.received(money.format(received));
	return planned ? text.transaction.expecting(money.format(planned)) : undefined;
}

/** Moves the focus with the arrow keys, or to the next choice that starts with the letter typed. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
	const buttons = [...event.currentTarget.querySelectorAll('button')];
	const place = buttons.findIndex((button) => button === document.activeElement);
	const after = [...buttons.slice(place + 1), ...buttons.slice(0, place + 1)];
	const startsWith = (button: HTMLElement) => button.innerText.charAt(0).localeCompare(event.key, undefined, { sensitivity: 'base' }) === 0;
	const keys: Record<string, HTMLElement | undefined> = { ArrowDown: buttons[place + 1], ArrowUp: buttons[place - 1], Home: buttons[0], End: buttons.at(-1) };
	const next = event.key in keys ? keys[event.key] : /^\p{L}$/u.test(event.key) && !event.ctrlKey && !event.metaKey ? after.find(startsWith) : undefined;
	if (!next) return;
	event.preventDefault();
	next.focus();
}

/**
 * A field that chooses a category or income source from a sheet. A phone draws a `select` its own
 * way, and there the names of the groups look like more categories.
 */
export function LinePicker({ label, value, lines, money, extra = [], isInvalid = false, onChoose, onAdd }: Props) {
	const [isOpen, setIsOpen] = useState(false);
	const sections: { id: string; name: string | null; options: Option[] }[] = [
		{ id: ':first', name: null, options: [...extra, { value: UNKNOWN, name: text.unknown }] },
		{ id: ':income', name: text.income, options: lines.income.map((each) => ({ value: each.id, name: each.name, amount: amountOf(each, money) })) },
		...lines.groups.map((group) => ({
			id: group.id,
			name: group.id ? group.name : text.plan.other,
			options: group.categories.map((each) => ({ value: each.id, name: each.name, amount: text.list.left(money.format(each.left)), isOver: each.left < 0 })),
		})),
	];
	const chosen = sections.flatMap(({ options }) => options).find((option) => option.value === value);

	const nameAndAmount = ({ name, amount, isOver }: Option) => (
		<>
			<span>{name}</span>
			{amount && <small className={isOver ? 'over' : undefined}>{amount}</small>}
		</>
	);

	return (
		<>
			<button
				type="button"
				name="line"
				className="picker"
				aria-haspopup="dialog"
				aria-label={[label, chosen?.name ?? text.transaction.chooseCategory, chosen?.amount].filter(Boolean).join(': ')}
				aria-invalid={isInvalid}
				onClick={() => setIsOpen(true)}
			>
				{chosen ? nameAndAmount(chosen) : <span>{text.transaction.chooseCategory}</span>}
			</button>
			{isOpen &&
				createPortal(
					<Sheet title={text.transaction.chooseCategory} focus={chosen ? '[aria-current]' : 'li button'} onClose={() => setIsOpen(false)}>
						<div className="options" onKeyDown={moveFocus}>
							{sections
								.filter(({ options }) => options.length)
								.map(({ id, name, options }) => (
									<section key={id} aria-label={name ?? undefined}>
										{name && <h3>{name}</h3>}
										<ul>
											{id === ':first' && onAdd && (
												<li>
													<button
														type="button"
														className="new"
														onClick={() => {
															setIsOpen(false);
															onAdd();
														}}
													>
														{text.transaction.plusCategory}
													</button>
												</li>
											)}
											{options.map((option) => (
												<li key={option.value}>
													<button
														type="button"
														aria-current={option === chosen || undefined}
														onClick={() => {
															setIsOpen(false);
															onChoose(option.value);
														}}
													>
														{nameAndAmount(option)}
													</button>
												</li>
											))}
										</ul>
									</section>
								))}
						</div>
						<div className="actions">
							<button type="button" onClick={() => setIsOpen(false)}>
								{text.cancel}
							</button>
						</div>
					</Sheet>,
					document.body,
				)}
		</>
	);
}
