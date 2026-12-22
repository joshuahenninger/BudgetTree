import { useEffect, useState, useSyncExternalStore } from 'react';
import { type Item, ItemDialog } from './ItemDialog.tsx';
import { PlanView } from './PlanView.tsx';
import { TransactionDialog } from './TransactionDialog.tsx';
import { TransactionsView } from './TransactionsView.tsx';
import { type Edit, applyEdit, editTime } from './edits.ts';
import { type Books, type Month, type Transaction, monthOfDay } from './files.ts';
import type { BudgetKeeper, KeeperState } from './keeper.ts';
import { type MonthView, planSource, viewMonth } from './math.ts';
import { needsNewKey } from './problem.ts';
import { readTransactionsHash, transactionsHash, useHash } from './route.ts';
import type { Connection } from './storage.ts';
import { addMonths, formatShort, monthName, thisMonth } from './words.ts';

interface Props {
	/** Null while this device shows the sample. */
	connection: Connection | null;
	keeper: BudgetKeeper;
	leave: { label: string; run: () => void };
}

/** A short message after a change. */
interface Notice {
	text: string;
	undo?: () => void;
}

type Dialog = { kind: 'item'; item: Item } | { kind: 'transaction'; id: string | null };

const NOTICE_MS = 5_000;
const UNDO_MS = 12_000;

function statusText({ waiting, sync }: KeeperState): string {
	if (sync.kind === 'failed' && sync.problem.kind === 'offline') return waiting ? 'Offline. Saved on this device' : 'Offline';
	if (!waiting) return sync.kind === 'failed' ? "Can't check GitHub" : 'Saved to GitHub';
	return sync.kind === 'running' ? 'Saving…' : 'Saved on this device';
}

/** Keeps the budget backed up while the page is open, when it is put away, and when it is opened again. */
function useBackups(keeper: BudgetKeeper) {
	useEffect(() => {
		const stop = keeper.start();
		const onVisibility = () => {
			if (!document.hidden || keeper.getState().waiting) void keeper.sync();
		};
		document.addEventListener('visibilitychange', onVisibility);
		addEventListener('online', keeper.sync);
		return () => {
			stop();
			document.removeEventListener('visibilitychange', onVisibility);
			removeEventListener('online', keeper.sync);
		};
	}, [keeper]);
}

function advice({ leftToBudget, income }: MonthView): string {
	if (leftToBudget < 0) return 'Over your income.';
	if (leftToBudget > 0) return 'Give these dollars a job.';
	return income.some(({ planned }) => planned) ? 'Every dollar has a job.' : 'Start with the income you expect.';
}

/** Says where the transaction's category or income source stands now, such as "Groceries: $146 left". */
function standing(books: Books, { date, line }: Transaction, shown: Month): string {
	const month = monthOfDay(date);
	const { income, groups } = viewMonth(books, month);
	const source = income.find(({ id }) => id === line);
	const category = groups.flatMap(({ categories }) => categories).find(({ id }) => id === line);
	const text = source ? `${source.name}: ${formatShort(source.received)} received` : category ? `${category.name}: ${formatShort(category.left)} left` : 'Saved';
	return month === shown ? text : `${text} in ${monthName(month)}`;
}

export function BudgetPage({ connection, keeper, leave }: Props) {
	const state = useSyncExternalStore(keeper.subscribe, keeper.getState);
	const { books, sync, waiting } = state;
	const [month, setMonth] = useState<Month>(() => thisMonth());
	const [dialog, setDialog] = useState<Dialog | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const list = readTransactionsHash(useHash());
	useBackups(keeper);

	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(null), notice.undo ? UNDO_MS : NOTICE_MS);
		return () => clearTimeout(timer);
	}, [notice]);

	const view = viewMonth(books, month);
	const source = planSource(books, month);
	const waitingToStart = !view.started && source !== null;
	const known = [thisMonth(), ...Object.keys(books.months)].sort();
	const { edit } = keeper;
	const close = () => setDialog(null);
	const openItem = (item: Item) => setDialog({ kind: 'item', item });

	function saveTransaction(id: string, transaction: Transaction) {
		const change: Edit = { kind: 'transaction', id, transaction };
		edit(change);
		setNotice({ text: standing(applyEdit(books, change), transaction, month) });
		close();
	}

	function deleteTransaction(id: string, transaction: Transaction) {
		edit({ kind: 'delete-transaction', id });
		setNotice({
			text: `Deleted ${transaction.payee} ${formatShort(transaction.amount)}`,
			undo() {
				edit({ kind: 'transaction', id, transaction: { ...transaction, edited: editTime(transaction) } });
				setNotice({ text: `${transaction.payee} is back` });
			},
		});
		close();
	}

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
						{statusText(state)}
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

			{sync.kind === 'failed' && sync.problem.kind !== 'offline' && (
				<div className="error" role="alert">
					<p>
						{waiting > 0 && 'Your latest changes are safe on this device, but they are not on GitHub yet. '}
						{sync.problem.message}
					</p>
					<div className="actions">
						<button type="button" onClick={keeper.sync}>
							Try again
						</button>
						{connection && needsNewKey(sync.problem) && (
							<a className="button" href="#connect">
								Use a new key
							</a>
						)}
					</div>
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
				{!list && !waitingToStart && (
					<div className="left-to-budget" data-state={view.leftToBudget < 0 ? 'over' : view.leftToBudget > 0 ? 'under' : 'zero'}>
						<p>
							Left to budget <strong>{formatShort(view.leftToBudget)}</strong>
						</p>
						<p className="quiet">{advice(view)}</p>
					</div>
				)}
			</section>

			{list ? (
				<TransactionsView books={books} month={month} line={list.line} onOpen={(id) => setDialog({ kind: 'transaction', id })} />
			) : waitingToStart ? (
				<section className="start">
					<p>
						{monthName(month)} hasn't started. It begins with a copy of your {monthName(source)} plan, and you change what's different.
					</p>
					<button type="button" className="primary" onClick={() => edit({ kind: 'start-month', month })}>
						Start {monthName(month)}
					</button>
				</section>
			) : (
				<PlanView view={view} onEdit={edit} onOpen={openItem} />
			)}

			{!list && archived.length > 0 && (
				<details>
					<summary>Archived ({archived.length})</summary>
					<ul>
						{archived.map(({ name, item }) => (
							<li key={item.id}>
								<button type="button" className="add" onClick={() => openItem(item)}>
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

			<div className="dock">
				<div role="status">
					{notice && (
						<p className="notice">
							{notice.text}
							{notice.undo && (
								<button type="button" onClick={notice.undo}>
									Undo
								</button>
							)}
						</p>
					)}
				</div>
				<nav aria-label="Views">
					<a href="#" aria-current={list ? undefined : 'page'}>
						Budget
					</a>
					<button type="button" className="primary" aria-label="Add transaction" onClick={() => setDialog({ kind: 'transaction', id: null })}>
						+ Add
					</button>
					<a href={transactionsHash()} aria-current={list ? 'page' : undefined}>
						Transactions
					</a>
				</nav>
			</div>

			{dialog?.kind === 'item' && (
				<ItemDialog
					key={dialog.item.id}
					books={books}
					month={month}
					item={dialog.item}
					onEdit={edit}
					onShow={(line) => {
						location.hash = transactionsHash(line);
						close();
					}}
					onClose={close}
				/>
			)}
			{dialog?.kind === 'transaction' && (
				<TransactionDialog key={dialog.id} books={books} id={dialog.id} device={connection?.device ?? 'This device'} onSave={saveTransaction} onDelete={deleteTransaction} onClose={close} />
			)}
		</main>
	);
}
