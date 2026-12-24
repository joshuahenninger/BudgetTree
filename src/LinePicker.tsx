import { type ChangeEvent, type KeyboardEvent, useState } from 'react';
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
	/** False when the choice has to be a real category. */
	hasUnknown?: boolean;
	isInvalid?: boolean;
	onChoose: (value: string) => void;
	/** Makes a new category. Null when the budget has no group to put one in. */
	onAdd: (() => void) | null;
	/** Makes a new income source. Null when the money can't go to one. */
	onAddIncome?: (() => void) | null;
}

function amountOf({ planned, received }: IncomeView, money: Money): string | undefined {
	if (received) return text.list.received(money.format(received));
	return planned ? text.transaction.expecting(money.format(planned)) : undefined;
}

/** Text to compare in a search, without capitals or accents. */
const plain = (words: string) => words.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Moves the focus with the arrow keys, or to the search box when someone starts to type. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
	const search = event.currentTarget.querySelector('input');
	const buttons = [...event.currentTarget.querySelectorAll('button')];
	const isSearching = document.activeElement === search;
	// The key still types its letter, in the box that has the focus by then.
	if (!isSearching && /^[\p{L}\p{N}]$/u.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) return search?.focus();
	const place = buttons.findIndex((button) => button === document.activeElement);
	const keys: Record<string, HTMLElement | null | undefined> = {
		ArrowDown: buttons[place + 1],
		ArrowUp: place === 0 ? search : buttons[place - 1],
		...(!isSearching && { Home: buttons[0], End: buttons.at(-1) }),
	};
	const next = keys[event.key];
	if (!next) return;
	event.preventDefault();
	next.focus();
}

/**
 * A field that chooses a category or income source from a sheet. A phone draws a `select` its own
 * way, and there the names of the groups look like more categories.
 */
export function LinePicker({ label, value, lines, money, extra = [], hasUnknown = true, isInvalid = false, onChoose, onAdd, onAddIncome = null }: Props) {
	const [isOpen, setIsOpen] = useState(false);
	const [search, setSearch] = useState('');
	const sections: { id: string; name: string | null; options: Option[] }[] = [
		{ id: ':first', name: null, options: [...extra, ...(hasUnknown ? [{ value: UNKNOWN, name: text.unknown }] : [])] },
		{ id: ':income', name: text.income, options: lines.income.map((each) => ({ value: each.id, name: each.name, amount: amountOf(each, money) })) },
		...lines.groups.map((group) => ({
			id: group.id,
			name: group.id ? group.name : text.plan.other,
			options: group.categories.map((each) => ({ value: each.id, name: each.name, amount: text.list.left(money.format(each.left)), isOver: each.left < 0 })),
		})),
	];
	const chosen = sections.flatMap(({ options }) => options).find((option) => option.value === value);
	const wanted = plain(search);
	const found = sections.map((section) => ({ ...section, options: section.options.filter(({ name }) => plain(name).includes(wanted)) })).filter(({ id, options }) => options.length || (id === ':first' && !wanted));
	const first = found.flatMap(({ options }) => options)[0];

	function open() {
		setSearch('');
		setIsOpen(true);
	}

	function choose(option: Option) {
		setIsOpen(false);
		onChoose(option.value);
	}

	function find({ currentTarget: box }: ChangeEvent<HTMLInputElement>) {
		// The sheet keeps the height of the whole list, so the box doesn't move while someone types.
		const list = box.closest<HTMLElement>('.options')!;
		list.style.minHeight ||= `${list.getBoundingClientRect().height}px`;
		list.closest('dialog')!.scrollTop = 0;
		setSearch(box.value);
	}

	const nameAndAmount = ({ name, amount, isOver }: Option) => (
		<>
			<span>{name}</span>
			{amount && <small className={isOver ? 'over' : undefined}>{amount}</small>}
		</>
	);

	const adders = [
		{ name: text.transaction.plusIncome, add: onAddIncome },
		{ name: text.transaction.plusCategory, add: onAdd },
	].flatMap(({ name, add }) => (add ? [{ name, add }] : []));
	const addNew = adders.map(({ name, add }) => (
		<li key={name}>
			<button
				type="button"
				className="new"
				onClick={() => {
					setIsOpen(false);
					add();
				}}
			>
				{name}
			</button>
		</li>
	));

	return (
		<>
			<button
				type="button"
				name="line"
				className="picker"
				aria-haspopup="dialog"
				aria-label={[label, chosen?.name ?? text.transaction.chooseCategory, chosen?.amount].filter(Boolean).join(': ')}
				aria-invalid={isInvalid}
				onClick={open}
			>
				{chosen ? nameAndAmount(chosen) : <span>{text.transaction.chooseCategory}</span>}
			</button>
			{isOpen &&
				createPortal(
					<Sheet title={text.transaction.chooseCategory} focus={chosen ? '[aria-current]' : 'li button'} onClose={() => setIsOpen(false)}>
						<div className="options" onKeyDown={moveFocus}>
							<div className="find">
								<input
									type="search"
									aria-label={text.transaction.searchCategories}
									placeholder={text.transaction.searchCategories}
									autoComplete="off"
									enterKeyHint="done"
									value={search}
									onChange={find}
									onKeyDown={(event) => {
										if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
										event.preventDefault();
										if (wanted && first) choose(first);
									}}
								/>
							</div>
							{!first && (
								<p className="quiet" role="status">
									{text.list.noneMatch}
								</p>
							)}
							{!first && addNew.length > 0 && <ul>{addNew}</ul>}
							{found.map(({ id, name, options }) => (
								<section key={id} aria-label={name ?? undefined}>
									{name && <h3>{name}</h3>}
									<ul>
										{id === ':first' && !wanted && addNew}
										{options.map((option) => (
											<li key={option.value}>
												<button type="button" aria-current={option === chosen || undefined} onClick={() => choose(option)}>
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
