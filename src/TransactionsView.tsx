import { useState } from 'react';
import { type Books, type Day, type Transaction, UNKNOWN } from './files.ts';
import { type MonthView, uncategorized } from './math.ts';
import { moneyIn } from './money.ts';
import { text } from './text.ts';
import { dayName, monthName } from './words.ts';

interface Props {
	books: Books;
	view: MonthView;
	/** Shows only this income source's or category's transactions. Unknown shows earlier months too, until they are sorted. */
	line: string | undefined;
	onOpen: (id: string) => void;
	/** Opens the details of the income source or category. */
	onEditLine: () => void;
}

/** The month's transactions, newest first, by day. */
function byDay(entries: [string, Transaction][]): Map<Day, [string, Transaction][]> {
	const days = new Map<Day, [string, Transaction][]>();
	// The file lists them in the order they were added, and a sort keeps that order within a day.
	for (const entry of entries.reverse().sort(([, a], [, b]) => b.date.localeCompare(a.date))) {
		const day = entry[1].date;
		days.set(day, [...(days.get(day) ?? []), entry]);
	}
	return days;
}

export function TransactionsView({ books, view, line, onOpen, onEditLine }: Props) {
	const { month } = view;
	const [search, setSearch] = useState('');
	const money = moneyIn(books.budget.currency);
	const names = new Map([...books.budget.income, ...books.budget.categories].map(({ id, name }) => [id, name]));
	const nameOf = (id: string) => names.get(id) ?? text.unknown;
	const isUnknown = line === UNKNOWN;
	const source = view.income.find(({ id }) => id === line);
	const category = view.groups.flatMap(({ categories }) => categories).find(({ id }) => id === line);

	const all = isUnknown ? uncategorized(books, month) : Object.entries(books.months[month]?.transactions ?? {}).filter(([, each]) => line === undefined || each.line === line);
	const wanted = search.trim().toLowerCase();
	const found = all.filter(([, { payee, note, line: id, by, amount }]) =>
		[payee, note, nameOf(id), by, money.searchable(amount)].join('\n').toLowerCase().includes(wanted),
	);

	function whyEmpty(): string {
		if (all.length) return isUnknown ? text.list.noneMatch : text.list.noMatch(monthName(month));
		if (isUnknown) return text.list.allSorted;
		return line === undefined ? text.list.empty(monthName(month)) : text.list.emptyFor(nameOf(line), monthName(month));
	}

	return (
		<section className="transactions" aria-label={text.budget.transactions}>
			{line !== undefined && (
				<header>
					<h2>
						{nameOf(line)}
						{source && <small>{text.list.received(money.format(source.received))}</small>}
						{isUnknown && all.length > 0 && <small>{text.needCategory(all.length)}</small>}
						{category && <small className={category.left < 0 ? 'over' : undefined}>{text.list.left(money.format(category.left))}</small>}
					</h2>
					{!isUnknown && (
						<button type="button" onClick={onEditLine}>
							{text.list.edit}
						</button>
					)}
				</header>
			)}
			<div className="field">
				<input type="search" aria-label={isUnknown ? text.list.searchThese : text.list.searchLabel} placeholder={isUnknown ? text.list.searchThese : text.list.search(monthName(month))} value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
				{line === undefined && (
					<a className="button" href="#import">
						{text.list.import}
					</a>
				)}
			</div>
			{found.length === 0 && <p className="quiet empty">{whyEmpty()}</p>}
			{[...byDay(found)].map(([day, entries]) => (
				<section key={day}>
					<h3>{dayName(day)}</h3>
					<ul>
						{entries.map(([id, { type, amount, payee, note, line: lineId, by }]) => (
							<li key={id}>
								<button type="button" onClick={() => onOpen(id)}>
									<span>
										{payee}
										<small>
											<span className={names.has(lineId) ? undefined : 'over'}>{nameOf(lineId)}</span> · {by}
										</small>
										{note && <small>{note}</small>}
									</span>
									<span className={type}>{type === 'received' ? `+${money.format(amount)}` : money.format(amount)}</span>
								</button>
							</li>
						))}
					</ul>
				</section>
			))}
		</section>
	);
}
