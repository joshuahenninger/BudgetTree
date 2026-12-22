import { useState, useSyncExternalStore } from 'react';
import { type Item, ItemDialog } from './ItemDialog.tsx';
import { MoneyField } from './MoneyField.tsx';
import type { Month } from './files.ts';
import { BudgetKeeper } from './keeper.ts';
import { type MonthView, planSource, viewMonth } from './math.ts';
import type { BudgetHome, OpenBudget } from './session.ts';
import type { Connection } from './storage.ts';
import { addMonths, formatShort, monthName, thisMonth } from './words.ts';

interface Props {
	home: BudgetHome;
	/** Null while this device shows the sample. */
	connection: Connection | null;
	opened: OpenBudget;
	leave: { label: string; run: () => void };
}

const STATUS = { saved: 'Saved to GitHub', saving: 'Saving…', failed: 'Not saved' } as const;

function advice({ leftToBudget, income }: MonthView): string {
	if (leftToBudget < 0) return 'Over your income.';
	if (leftToBudget > 0) return 'Give these dollars a job.';
	return income.some(({ planned }) => planned) ? 'Every dollar has a job.' : 'Start with the income you expect.';
}

export function BudgetPage({ home, connection, opened, leave }: Props) {
	const [keeper] = useState(() => new BudgetKeeper(home, opened));
	const { books, saving } = useSyncExternalStore(keeper.subscribe, keeper.getState);
	const [month, setMonth] = useState<Month>(() => thisMonth());
	const [item, setItem] = useState<Item | null>(null);

	const view = viewMonth(books, month);
	const source = planSource(books, month);
	const waitingToStart = !view.started && source !== null;
	const known = [thisMonth(), ...Object.keys(books.months)].sort();
	const plan = (line: string) => (amount: number) => void keeper.edit({ kind: 'plan', month, line, amount });

	const archived = [
		...books.budget.income.filter((line) => line.archived).map(({ id, name }) => ({ name, item: { kind: 'income', id } satisfies Item })),
		...books.budget.categories.filter((line) => line.archived).map(({ id, name, group }) => ({ name, item: { kind: 'category', id, group } satisfies Item })),
	];

	return (
		<main className="page">
			<header className="bar">
				<img src="./icon.svg" alt="" width="28" height="28" />
				<h1>BudgetTree</h1>
				{connection && (
					<p className="quiet" role="status">
						{STATUS[saving.kind]}
					</p>
				)}
			</header>

			{!connection && (
				<aside className="sample">
					<p>
						<strong>This is a sample budget.</strong> Try anything. Your changes stay in this browser.
					</p>
					<a className="button" href="#connect">
						Start your own budget
					</a>
				</aside>
			)}

			{saving.kind === 'failed' && (
				<div className="error" role="alert">
					<p>Your last changes aren't saved yet. {saving.problem.message} Keep this page open until they are.</p>
					<button type="button" onClick={keeper.save}>
						Try again
					</button>
				</div>
			)}

			<section className="top" aria-label="Month">
				<nav>
					<button type="button" aria-label="Previous month" disabled={month <= known[0]!} onClick={() => setMonth(addMonths(month, -1))}>
						‹
					</button>
					<h2>{monthName(month)}</h2>
					<button type="button" aria-label="Next month" disabled={month > known.at(-1)!} onClick={() => setMonth(addMonths(month, 1))}>
						›
					</button>
				</nav>
				{!waitingToStart && (
					<div className="left-to-budget" data-state={view.leftToBudget < 0 ? 'over' : view.leftToBudget > 0 ? 'under' : 'zero'}>
						<p>
							Left to budget <strong>{formatShort(view.leftToBudget)}</strong>
						</p>
						<p className="quiet">{advice(view)}</p>
					</div>
				)}
			</section>

			{waitingToStart ? (
				<section className="start">
					<p>
						{monthName(month)} hasn't started. It begins with a copy of your {monthName(source)} plan, and you change what's different.
					</p>
					<button type="button" className="primary" onClick={() => void keeper.edit({ kind: 'start-month', month })}>
						Start {monthName(month)}
					</button>
				</section>
			) : (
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
										<button type="button" onClick={() => setItem({ kind: 'income', id: line.id })}>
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
					<button type="button" className="add" onClick={() => setItem({ kind: 'income', id: null })}>
						Add income
					</button>

					{view.groups.map((group) => (
						<section key={group.id} aria-label={group.name}>
							<table>
								<thead>
									<tr>
										<th scope="col">
											{group.id ? (
												<button type="button" onClick={() => setItem({ kind: 'group', id: group.id })}>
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
												<button type="button" onClick={() => setItem({ kind: 'category', id: line.id, group: group.id })}>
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
								<button type="button" className="add" onClick={() => setItem({ kind: 'category', id: null, group: group.id })}>
									Add category
								</button>
							)}
						</section>
					))}
					<button type="button" className="add" onClick={() => setItem({ kind: 'group', id: null })}>
						Add group
					</button>
				</>
			)}

			{archived.length > 0 && (
				<details>
					<summary>Archived ({archived.length})</summary>
					<ul>
						{archived.map(({ name, item: line }) => (
							<li key={line.id}>
								<button type="button" className="add" onClick={() => setItem(line)}>
									{name}
								</button>
							</li>
						))}
					</ul>
				</details>
			)}

			<footer>
				{connection && (
					<p className="quiet">
						{connection.device} is connected to{' '}
						<a href={`https://github.com/${connection.repo}`} target="_blank" rel="noreferrer">
							{connection.repo}
						</a>
					</p>
				)}
				<button type="button" onClick={leave.run}>
					{leave.label}
				</button>
			</footer>

			{item && <ItemDialog key={item.id} books={books} month={month} item={item} onEdit={keeper.edit} onClose={() => setItem(null)} />}
		</main>
	);
}
