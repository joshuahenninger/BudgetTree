import { useEffect, useState, useSyncExternalStore } from 'react';
import { BackupProblem, backupStatus } from './BackupStatus.tsx';
import { type Item, ItemDialog } from './ItemDialog.tsx';
import { LanguageSelect } from './LanguageSelect.tsx';
import { type Movable, MoveBar } from './MoveBar.tsx';
import { PlanView } from './PlanView.tsx';
import { Rich } from './Rich.tsx';
import { SpendingView } from './SpendingView.tsx';
import { TransactionDialog } from './TransactionDialog.tsx';
import { TransactionsView } from './TransactionsView.tsx';
import { Wordmark } from './Wordmark.tsx';
import { type Edit, applyEdit, editTime, hasAmounts, planFromSpending } from './edits.ts';
import { type Amount, type Books, type Month, type Transaction, UNKNOWN, monthOfDay } from './files.ts';
import type { BudgetKeeper } from './keeper.ts';
import { type CategoryView, type MonthView, moneyFlow, planSource, viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { CONNECT, CONNECT_EXISTING, SPENDING, readTransactionsHash, transactionsHash, useHash } from './route.ts';
import type { Connection } from './storage.ts';
import { text } from './text.ts';
import { addMonths, currencyName, monthName, thisMonth } from './words.ts';

interface Props {
	/** Null while this device shows the sample. */
	connection: Connection | null;
	keeper: BudgetKeeper;
	onReset: () => void;
}

/** A short message after a change. */
interface Notice {
	text: string;
	undo?: () => void;
}

type Dialog = { kind: 'item'; item: Item } | { kind: 'transaction'; id: string | null };

const NOTICE_MS = 5_000;
const UNDO_MS = 12_000;

function advice({ leftToBudget, income }: MonthView): string {
	if (leftToBudget < 0) return text.budget.overIncome;
	if (leftToBudget > 0) return text.budget.giveItAJob;
	return income.some(({ counted }) => counted) ? text.budget.allHasAJob : text.budget.startWithIncome;
}

/** Says where the transaction's category or income source stands now, such as "Groceries: $146 left". */
function standing(books: Books, { date, line }: Transaction, shown: Month): string {
	const month = monthOfDay(date);
	const money = moneyIn(books.budget.currency);
	const { income, groups, unknown } = viewMonth(books, month, thisMonth());
	if (line === UNKNOWN) return text.needCategory(unknown.count);
	const source = income.find(({ id }) => id === line);
	const category = groups.flatMap(({ categories }) => categories).find(({ id }) => id === line);
	const { received, left, saved, inMonth } = text.notices;
	const message = source ? received(source.name, money.format(source.received)) : category ? left(category.name, money.format(category.left)) : saved;
	return month === shown ? message : inMonth(message, monthName(month));
}

export function BudgetPage({ connection, keeper, onReset }: Props) {
	const state = useSyncExternalStore(keeper.subscribe, keeper.getState);
	const { books } = state;
	const [month, setMonth] = useState<Month>(() => thisMonth());
	const [dialog, setDialog] = useState<Dialog | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [moving, setMoving] = useState<Movable | null>(null);
	// It stays for the whole visit, so the page doesn't jump when the first amount goes in.
	const [isNew] = useState(() => !hasAmounts(books));
	const hash = useHash();
	const isSpending = hash === SPENDING;
	const address = readTransactionsHash(hash);
	const lines: (Item & { id: string })[] = [
		...books.budget.income.map(({ id }) => ({ kind: 'income', id }) as const),
		...books.budget.categories.map(({ id, group }) => ({ kind: 'category', id, group }) as const),
	];
	/** The category or income source whose transactions are open. */
	const open = lines.find(({ id }) => id === address?.line) ?? null;
	const openId = address?.line === UNKNOWN ? UNKNOWN : open?.id;
	// An address for a line that is gone shows the budget.
	const list = openId !== undefined || (address !== null && address.line === undefined);
	const isBudget = !list && !isSpending;

	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(null), notice.undo ? UNDO_MS : NOTICE_MS);
		return () => clearTimeout(timer);
	}, [notice]);

	const money = moneyIn(books.budget.currency);
	const view = viewMonth(books, month, thisMonth());
	const flow = moneyFlow(books, month);
	const source = planSource(books, month);
	const waitingToStart = !view.started && source !== null;
	const lastMonth = addMonths(month, -1);
	const known = [thisMonth(), ...Object.keys(books.months)].sort();
	const { edit } = keeper;
	const close = () => setDialog(null);

	function openItem(item: Item) {
		if (item.id === null || item.kind === 'group') return setDialog({ kind: 'item', item });
		location.hash = transactionsHash(item.id);
	}

	const selected = !isBudget || waitingToStart ? null : moving;

	function saveTransaction(id: string, transaction: Transaction) {
		const change: Edit = { kind: 'transaction', id, transaction };
		edit(change);
		setNotice({ text: standing(applyEdit(books, change), transaction, month) });
		close();
	}

	function deleteTransaction(id: string, transaction: Transaction) {
		edit({ kind: 'delete-transaction', id });
		setNotice({
			text: text.notices.deleted(transaction.payee, money.format(transaction.amount)),
			undo() {
				edit({ kind: 'transaction', id, transaction: { ...transaction, edited: editTime(transaction) } });
				setNotice({ text: text.notices.isBack(transaction.payee) });
			},
		});
		close();
	}

	function matchSpent({ id, name, planned, spent }: CategoryView) {
		const plan = (amount: Amount): Notice => {
			edit({ kind: 'plan', month, line: id, amount });
			return { text: text.notices.planned(name, money.format(amount)) };
		};
		setNotice({ ...plan(spent), undo: () => setNotice(plan(planned)) });
	}

	function planNextMonth(isFresh: boolean) {
		const next = addMonths(month, 1);
		const { edits, undo } = planFromSpending(books, month, isFresh);
		edits.forEach(edit);
		setMonth(next);
		location.hash = '';
		setNotice({
			text: text.notices.plannedMonth(monthName(next)),
			undo() {
				undo.forEach(edit);
				setNotice({ text: text.notices.planIsBack(monthName(next)) });
			},
		});
	}

	const archived = [
		...books.budget.income.filter((line) => line.archived).map(({ id, name }) => ({ name, item: { kind: 'income', id } satisfies Item })),
		...books.budget.categories.filter((line) => line.archived).map(({ id, name, group }) => ({ name, item: { kind: 'category', id, group } satisfies Item })),
	];

	return (
		<main className="page">
			<header className="bar">
				<img src="./icon.svg" alt="" width="28" height="28" />
				<h1>
					<Wordmark />
				</h1>
				{connection && (
					<>
						<p className="quiet" role="status">
							{backupStatus(state)}
						</p>
						<a className="gear" href="#settings" aria-label={text.budget.settings}>
							<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
								<path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
								<circle cx="16" cy="7" r="2.5" />
								<circle cx="8" cy="17" r="2.5" />
							</svg>
						</a>
					</>
				)}
			</header>

			{!connection && (
				<aside className="sample">
					<p>
						<Rich>{text.budget.sample}</Rich>
					</p>
					<a className="button" href={CONNECT}>
						{text.budget.startYourOwn}
					</a>
					<a href={CONNECT_EXISTING}>{text.budget.connectExisting}</a>
				</aside>
			)}

			<BackupProblem state={state} connected={connection !== null} onRetry={keeper.sync} />

			<section className="top" aria-label={text.budget.month}>
				<nav>
					<button type="button" aria-label={text.budget.previousMonth} disabled={month <= known[0]!} onClick={() => setMonth(addMonths(month, -1))}>
						‹
					</button>
					<h2>{monthName(month)}</h2>
					<button type="button" aria-label={text.budget.nextMonth} disabled={month > known.at(-1)!} onClick={() => setMonth(addMonths(month, 1))}>
						›
					</button>
				</nav>
				{isBudget && !waitingToStart && (
					<div className="left-to-budget" data-state={view.leftToBudget < 0 ? 'over' : view.leftToBudget > 0 ? 'under' : 'zero'}>
						<p>
							{text.budget.leftToBudget}
							<small>{advice(view)}</small>
							{view.carriedIn !== 0 && <small>{text.budget.fromLastMonth(money.format(view.carriedIn))}</small>}
						</p>
						<strong>{money.format(view.leftToBudget)}</strong>
					</div>
				)}
			</section>

			{connection && isNew && isBudget && (
				<p className="quiet currency">
					<Rich links={{ settings: { href: '#settings' } }}>{text.budget.amountsAreIn(currencyName(books.budget.currency))}</Rich>
				</p>
			)}

			{isBudget && (flow.received !== 0 || flow.spent !== 0) && (
				<a className="flow" href={SPENDING} onClick={() => setMoving(null)}>
					<span>
						<small>{text.received}</small>
						{money.format(flow.received)}
					</span>
					<span>
						<small>{text.spent}</small>
						{money.format(flow.spent)}
					</span>
					<small>{text.spending.open}</small>
				</a>
			)}

			{isBudget && view.unknown.count > 0 && (
				<a className="unknown" href={transactionsHash(UNKNOWN)} onClick={() => setMoving(null)}>
					<span>
						{text.unknown}
						<small>{text.needCategory(view.unknown.count)}</small>
					</span>
					<strong className={view.unknown.left < 0 ? 'over' : undefined}>{money.format(view.unknown.left)}</strong>
				</a>
			)}

			{isSpending ? (
				<SpendingView key={month} books={books} month={month} onPlan={planNextMonth} />
			) : list ? (
				<TransactionsView key={`transactions of ${openId}`} books={books} view={view} line={openId} onOpen={(id) => setDialog({ kind: 'transaction', id })} onEditLine={() => open && setDialog({ kind: 'item', item: open })} />
			) : waitingToStart ? (
				<section className="start">
					<p>{text.budget.notStarted(monthName(month), monthName(source))}</p>
					<button type="button" className="primary" onClick={() => edit({ kind: 'start-month', month })}>
						{text.budget.start(monthName(month))}
					</button>
					{moneyFlow(books, lastMonth).lines.length > 0 && (
						<button
							type="button"
							onClick={() => {
								setMonth(lastMonth);
								location.hash = SPENDING;
							}}
						>
							{text.budget.planFromSpending(monthName(lastMonth))}
						</button>
					)}
				</section>
			) : (
				<PlanView view={view} money={money} selected={selected} onEdit={edit} onMatchSpent={matchSpent} onOpen={(item) => (selected && item.id !== null ? setMoving({ kind: item.kind, id: item.id }) : openItem(item))} />
			)}

			{isBudget && archived.length > 0 && (
				<details>
					<summary>{text.budget.archived(archived.length)}</summary>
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
				<a href="#privacy">{text.privacy}</a>
				{!connection && (
					<>
						<LanguageSelect />
						<button type="button" onClick={onReset}>
							{text.budget.resetSample}
						</button>
					</>
				)}
			</footer>

			<div className="dock">
				<div role="status">
					{notice && (
						<p className="notice">
							{notice.text}
							{notice.undo && (
								<button type="button" onClick={notice.undo}>
									{text.budget.undo}
								</button>
							)}
						</p>
					)}
				</div>
				{selected ? (
					<MoveBar view={view} item={selected} onEdit={edit} onDone={() => setMoving(null)} />
				) : (
					<nav aria-label={text.budget.views}>
						<a href="#" aria-current={isBudget ? 'page' : openId || isSpending ? 'true' : undefined}>
							{text.budget.budget}
						</a>
						<button type="button" className="primary" aria-label={text.budget.addTransaction} onClick={() => setDialog({ kind: 'transaction', id: null })}>
							{text.budget.plusAdd}
						</button>
						<a href={transactionsHash()} aria-current={list && !openId ? 'page' : undefined}>
							{text.budget.transactions}
						</a>
					</nav>
				)}
			</div>

			{dialog?.kind === 'item' && (
				<ItemDialog
					key={dialog.item.id}
					books={books}
					month={month}
					item={dialog.item}
					onEdit={edit}
					onMove={
						waitingToStart
							? null
							: (item) => {
									location.hash = '';
									setMoving(item);
									close();
								}
					}
					onClose={close}
				/>
			)}
			{dialog?.kind === 'transaction' && (
				<TransactionDialog key={dialog.id} books={books} id={dialog.id} open={openId ?? null} device={connection?.device ?? text.budget.thisDevice} onEdit={edit} onSave={saveTransaction} onDelete={deleteTransaction} onClose={close} />
			)}
		</main>
	);
}
