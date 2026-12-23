import { type ChangeEvent, useState, useSyncExternalStore } from 'react';
import { LineOptions, linesFor } from './LineOptions.tsx';
import { Rich } from './Rich.tsx';
import { type FileProblem, readChase } from './chase.ts';
import { applyEdit } from './edits.ts';
import { type Month, bankRowKey, monthOfDay } from './files.ts';
import type { BudgetKeeper } from './keeper.ts';
import { type MonthView, viewMonth } from './math.ts';
import { type Money, moneyIn } from './money.ts';
import { type Choice, type Review, type ReviewRow, changeRow, importEdit, isReady, isUndecided, reviewFile } from './review.ts';
import { transactionsHash } from './route.ts';
import type { Connection } from './storage.ts';
import { text } from './text.ts';
import { dayName, thisMonth, today } from './words.ts';

const words = text.import;

// An id could be any text, so these have a mark that the app's own ids never do.
const SAME = ':same';
const LEAVE_OUT = ':leave-out';

function explain(problem: FileProblem): string {
	switch (problem.problem) {
		case 'not-chase':
			return words.notChase;
		case 'no-account':
			return words.noAccount;
		case 'bad-row':
			return words.badRow(problem.number);
	}
}

interface RowProps {
	row: ReviewRow;
	/** The month the row is in. */
	view: MonthView;
	money: Money;
	/** How many rows in the file look the same as this one, itself included. */
	alike: number;
	onChange: (change: Partial<Pick<ReviewRow, 'payee' | 'choice'>>) => void;
}

function Row({ view, money, row: { row, type, payee, date, section, choice, entered }, alike, onChange }: RowProps) {
	const amount = money.format(Math.abs(row.amount));
	const adding = choice === null || choice.kind === 'add';
	const label = (field: string) => `${field}: ${row.text}`;
	const before = entered && `${entered.transaction.payee} ${money.format(entered.transaction.amount)}`;

	function choose({ currentTarget: { value } }: ChangeEvent<HTMLSelectElement>) {
		const next: Choice = value === LEAVE_OUT ? { kind: 'leave-out' } : value === SAME && entered ? { kind: 'same', id: entered.id } : { kind: 'add', line: value };
		onChange({ choice: next });
	}

	return (
		<li>
			<div className="what">
				{adding ? (
					<input aria-label={label(text.transaction.payee)} value={payee} maxLength={80} autoComplete="off" autoCapitalize="words" onChange={(event) => onChange({ payee: event.currentTarget.value })} />
				) : (
					<strong>{payee}</strong>
				)}
				<span className={type}>{type === 'received' ? `+${amount}` : amount}</span>
			</div>
			<small>
				{dayName(date)} · {row.text}
			</small>
			{entered && before && section === 'new' && (
				<small className="ask">
					{words.youEntered(before, dayName(entered.transaction.date))}
					{entered.transaction.amount !== Math.abs(row.amount) && ` ${words.changesTo(amount)}`}
				</small>
			)}
			{alike > 1 && <small className="ask">{words.alike(alike)}</small>}
			<select aria-label={label(text.transaction.category)} value={choice === null ? '' : choice.kind === 'add' ? choice.line : choice.kind === 'same' ? SAME : LEAVE_OUT} onChange={choose}>
				<option value="" disabled>
					{text.transaction.chooseCategory}
				</option>
				{before && <option value={SAME}>{words.same(before)}</option>}
				<option value={LEAVE_OUT}>{words.leaveOut}</option>
				<LineOptions {...linesFor(view, type)} money={money} />
			</select>
		</li>
	);
}

interface Props {
	/** Null while this device shows the sample. */
	connection: Connection | null;
	keeper: BudgetKeeper;
}

interface Opened extends Omit<Review, 'rows'> {
	account: string;
	/** Every transaction in the file, pending ones included. */
	total: number;
	pending: number;
}

/** Brings in transactions from a file that Chase made. The file is read here and never sent anywhere. */
export function ImportPage({ connection, keeper }: Props) {
	const { books } = useSyncExternalStore(keeper.subscribe, keeper.getState);
	const [file, setFile] = useState<Opened | null>(null);
	const [rows, setRows] = useState<ReviewRow[]>([]);
	const [problem, setProblem] = useState<string | null>(null);
	const [done, setDone] = useState<string | null>(null);

	async function open({ currentTarget: field }: ChangeEvent<HTMLInputElement>) {
		const [chosen] = field.files ?? [];
		if (!chosen) return;
		const result = readChase(chosen.name, await chosen.text(), moneyIn(books.budget.currency, 'en-US'));
		// The same file can be chosen again after a mistake.
		field.value = '';
		setDone(null);
		setProblem('problem' in result ? explain(result) : null);
		if ('problem' in result) return setFile(null);
		const { rows, ...counts } = reviewFile(books, result, today());
		setRows(rows);
		setFile({ ...counts, account: result.account, total: result.rows.length + result.pending, pending: result.pending });
		scrollTo(0, 0);
	}

	function save() {
		const edit = importEdit(books, rows, connection?.device ?? text.budget.thisDevice);
		keeper.edit(edit);
		const left = rows.filter(isUndecided);
		const added = rows.filter((row) => isReady(row) && row.choice?.kind === 'add').length;
		setDone(added ? words.added(added) : text.notices.saved);
		setRows(left);
		if (!left.length) setFile(null);
		scrollTo(0, 0);
	}

	const chooser = (
		<label className="button choose">
			{file || done ? words.another : words.choose}
			{/* Phones call a CSV file by several types, and a filter would hide some of them. */}
			<input type="file" onChange={open} />
		</label>
	);
	const top = (
		<>
			<a href={transactionsHash()}>{words.back}</a>
			<div>
				<h1>{words.title}</h1>
				<div role="status">{done && <p className="tip">{done}</p>}</div>
			</div>
		</>
	);

	if (!file)
		return (
			<main className="page settings">
				{top}
				<section>
					<ol>
						{[words.step1, words.step2, words.step3].map((step) => (
							<li key={step}>
								<Rich links={{ chase: { href: 'https://www.chase.com', target: '_blank', rel: 'noreferrer' } }}>{step}</Rich>
							</li>
						))}
					</ol>
					<div className="actions">{chooser}</div>
					{problem && (
						<p className="problem" role="alert">
							{problem}
						</p>
					)}
					<p className="quiet">{words.computer}</p>
					<p className="quiet">{words.stays}</p>
				</section>
			</main>
		);

	const money = moneyIn(books.budget.currency);
	const viewOf = (month: Month): MonthView => viewMonth(applyEdit(books, { kind: 'start-month', month }), month, thisMonth());
	const views = new Map([...new Set(rows.map(({ date }) => monthOfDay(date)))].map((month) => [month, viewOf(month)]));
	const income = new Set(books.budget.income.map(({ id }) => id));
	const looks = (row: ReviewRow) => bankRowKey({ ...row.row, copy: 1 });
	const list = (section: ReviewRow['section']) => rows.filter((row) => row.section === section);
	const listOf = (shown: ReviewRow[]) => (
		<ul className="review">
			{shown.map((row) => (
				<Row key={row.key} view={views.get(monthOfDay(row.date))!} money={money} row={row} alike={rows.filter((each) => looks(each) === looks(row)).length} onChange={(change) => setRows((before) => changeRow(before, row.key, change, income))} />
			))}
		</ul>
	);
	const [fresh, entered, leftOut] = [list('new'), list('entered'), list('left-out')];
	const ready = rows.filter(isReady);
	const adding = ready.filter(({ choice }) => choice?.kind === 'add').length;
	const undecided = rows.filter(isUndecided).length;
	const counts = [file.already && words.already(file.already), file.pending && words.pending(file.pending), file.early && words.early(file.early)].filter(Boolean);

	return (
		<main className="page settings">
			{top}
			<p>
				{[words.inFile(file.total, file.account), ...counts].join(' ')}
				{ready.length + undecided === 0 && ` ${words.nothingNew}`}
			</p>
			{fresh.length > 0 && (
				<div>
					<h2>{words.toReview(fresh.length)}</h2>
					{listOf(fresh)}
				</div>
			)}
			{entered.length > 0 && (
				<details>
					<summary>{words.entered(entered.length)}</summary>
					<p className="quiet">{words.enteredHelp}</p>
					{listOf(entered)}
				</details>
			)}
			{leftOut.length > 0 && (
				<details>
					<summary>{words.leftOut(leftOut.length)}</summary>
					<p className="quiet">{words.leftOutHelp}</p>
					{listOf(leftOut)}
				</details>
			)}
			{ready.length + undecided === 0 && <div className="actions">{chooser}</div>}
			{ready.length + undecided > 0 && (
				<div className="dock">
					<div className="move">
						<p className="quiet">{undecided > 0 && words.undecided(undecided)}</p>
						<button type="button" onClick={() => setFile(null)}>
							{text.cancel}
						</button>
						<button type="button" className="primary" disabled={!ready.length} onClick={save}>
							{adding ? words.add(adding) : text.save}
						</button>
					</div>
				</div>
			)}
		</main>
	);
}
