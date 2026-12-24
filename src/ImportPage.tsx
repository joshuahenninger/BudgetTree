import { type ChangeEvent, type FormEvent, useState, useSyncExternalStore } from 'react';
import { ChargeSorter } from './ChargeSorter.tsx';
import { type Item, ItemDialog } from './ItemDialog.tsx';
import { LinePicker, linesFor } from './LinePicker.tsx';
import { Rich } from './Rich.tsx';
import { RuleDialog } from './RuleDialog.tsx';
import { type BankFile, type FileProblem, readBankFile } from './bank.ts';
import { applyEdit, newId } from './edits.ts';
import { type Account, type Month, type OrderItem, bankRowKey, monthOfDay, orderItemKey } from './files.ts';
import type { BudgetKeeper } from './keeper.ts';
import { type MonthView, viewMonth } from './math.ts';
import { type Money, moneyIn } from './money.ts';
import { chargesToSort, namesOf, newItems, readOrderFile } from './orders.ts';
import { type Choice, type Review, type ReviewRow, type RowChange, accountsIn, changeReview, importEdit, isReady, isUndecided, lacksCategory, likelyAccount, questionAbout, restToUnknown, reviewFile } from './review.ts';
import { transactionsHash } from './route.ts';
import type { Answer, Question } from './rules.ts';
import type { Connection } from './storage.ts';
import { text } from './text.ts';
import { dayName, thisMonth, today } from './words.ts';

const words = text.import;

// An id could be any text, so these have a mark that the app's own ids never do.
const SAME = ':same';
const LEAVE_OUT = ':leave-out';
const NEW_ACCOUNT = ':new';

const outside = (href: string) => ({ href, target: '_blank', rel: 'noreferrer' });
const AMAZON = { amazon: outside('https://www.amazon.com/hz/privacy-central/data-requests/preview.html') };
const BANKS = { chase: outside('https://www.chase.com'), capitalOne: outside('https://www.capitalone.com') };

const isTaken = (name: string, others: string[]) => others.some((each) => each.toLowerCase() === name.trim().toLowerCase());

function explain(problem: FileProblem): string {
	switch (problem.problem) {
		case 'unknown-format':
			return words.unknownFormat;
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
	onChange: (change: RowChange) => void;
	/** Makes a new category for the row. Null when the budget has no group to put one in. */
	onAdd: (() => void) | null;
	/** Makes a new income source for the row. */
	onAddIncome: () => void;
}

function Row({ view, money, row: { row, type, payee, note, date, section, choice, entered, items }, alike, onChange, onAdd, onAddIncome }: RowProps) {
	const [isNoting, setIsNoting] = useState(false);
	const amount = money.format(Math.abs(row.amount));
	const adding = choice === null || choice.kind === 'add';
	const label = (field: string) => `${field}: ${row.text}`;
	const before = entered && `${entered.transaction.payee} ${money.format(entered.transaction.amount)}`;

	function choose(value: string) {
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
			{items.length > 0 && <small className="ask">{text.orders.inCharge(namesOf(items))}</small>}
			{alike > 1 && <small className="ask">{words.alike(alike)}</small>}
			<LinePicker
				label={label(text.transaction.category)}
				value={choice === null ? '' : choice.kind === 'add' ? choice.line : choice.kind === 'same' ? SAME : LEAVE_OUT}
				lines={linesFor(view, type)}
				money={money}
				extra={[...(before ? [{ value: SAME, name: words.same(before) }] : []), { value: LEAVE_OUT, name: words.leaveOut }]}
				onChoose={choose}
				onAdd={onAdd}
				onAddIncome={type === 'received' ? onAddIncome : null}
			/>
			{adding &&
				(note || isNoting ? (
					<input aria-label={label(text.transaction.note)} placeholder={text.transaction.note} value={note} maxLength={200} autoComplete="off" autoCapitalize="sentences" autoFocus={isNoting} onChange={(event) => onChange({ note: event.currentTarget.value })} />
				) : (
					<button type="button" className="add" aria-label={label(words.addNote)} onClick={() => setIsNoting(true)}>
						{words.addNote}
					</button>
				))}
		</li>
	);
}

interface AccountNameProps {
	account: Account;
	/** The names of the other accounts. */
	others: string[];
	onRename: (name: string) => void;
}

function AccountName({ account, others, onRename }: AccountNameProps) {
	const [name, setName] = useState(account.name);
	const taken = isTaken(name, others);

	function rename(event: FormEvent) {
		event.preventDefault();
		if (name.trim() && !taken) onRename(name.trim());
	}

	return (
		<form onSubmit={rename}>
			<span className="field">
				<input aria-label={`${words.accountName}: ${account.name}`} value={name} maxLength={40} autoComplete="off" onChange={(event) => setName(event.currentTarget.value)} />
				<button type="submit" disabled={!name.trim() || taken || name.trim() === account.name}>
					{text.save}
				</button>
			</span>
			{taken && <small className="over">{words.nameTaken}</small>}
		</form>
	);
}

interface Props {
	/** Null while this device shows the sample. */
	connection: Connection | null;
	keeper: BudgetKeeper;
}

/** Brings in transactions from a bank's file, and what Amazon charges paid for from Amazon's. The file is read here and never sent anywhere. */
export function ImportPage({ connection, keeper }: Props) {
	const { books } = useSyncExternalStore(keeper.subscribe, keeper.getState);
	const [file, setFile] = useState<{ name: string; content: BankFile } | null>(null);
	/** The id of the account the file is from. A new account has its id before it has a name. */
	const [account, setAccount] = useState<string | null>(null);
	const [newName, setNewName] = useState('');
	const [review, setReview] = useState<Review | null>(null);
	/** The row that is waiting for its new category or income source. */
	const [adding, setAdding] = useState<{ row: ReviewRow; item: Item } | null>(null);
	/** The change that waits for an answer before the row gets it. */
	const [asking, setAsking] = useState<{ key: string; change: RowChange; question: Question } | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const [done, setDone] = useState<string | null>(null);
	const accounts = accountsIn(books);
	const device = connection?.device ?? text.budget.thisDevice;

	/** Saves the items at once, because they change no amount until their charge is sorted. */
	function rememberItems(items: OrderItem[]) {
		const fresh = newItems(books, items, thisMonth());
		if (fresh.length) keeper.edit({ kind: 'orders', items: fresh });
		const after = keeper.getState().books;
		const matched = new Set(chargesToSort(after).flatMap((charge) => charge.items.map(orderItemKey)));
		const waiting = fresh.filter((item) => !matched.has(orderItemKey(item))).length;
		setDone([fresh.length ? text.orders.saved(fresh.length) : text.orders.nothingNew, waiting && text.orders.waiting(waiting)].filter(Boolean).join(' '));
	}

	function chooseAccount(content: BankFile, id: string) {
		setAccount(id);
		setReview(reviewFile(books, content, id, today()));
	}

	function close() {
		setFile(null);
		setAccount(null);
		setNewName('');
		setReview(null);
	}

	async function open({ currentTarget: field }: ChangeEvent<HTMLInputElement>) {
		const [chosen] = field.files ?? [];
		if (!chosen) return;
		const written = await chosen.text();
		const plain = moneyIn(books.budget.currency, 'en-US');
		const items = readOrderFile(written, plain, books.budget.currency);
		const isOrders = Array.isArray(items) || items.problem !== 'unknown-format';
		const content = isOrders ? items : readBankFile(written, plain);
		// The same file can be chosen again after a mistake.
		field.value = '';
		close();
		setDone(null);
		setProblem('problem' in content ? explain(content) : null);
		scrollTo(0, 0);
		if ('problem' in content) return;
		if (Array.isArray(content)) return rememberItems(content);
		setFile({ name: chosen.name, content });
		const known = accounts.length ? likelyAccount(books, content)?.id : newId();
		if (known) chooseAccount(content, known);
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

	const charges = file ? [] : chargesToSort(books);
	if (!file)
		return (
			<main className="page settings">
				{top}
				{charges.length > 0 && (
					<ChargeSorter
						books={books}
						charges={charges}
						device={device}
						keeper={keeper}
						onSave={(count) => {
							setDone(text.orders.sorted(count));
							scrollTo(0, 0);
						}}
					/>
				)}
				<section>
					<ol>
						{[words.step1, words.step2, words.step3].map((step) => (
							<li key={step}>
								<Rich links={BANKS}>{step}</Rich>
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
				<section>
					<h2>{text.orders.title}</h2>
					<p>
						<Rich links={AMAZON}>{text.orders.help}</Rich>
					</p>
					<p className="quiet">{text.orders.stays}</p>
				</section>
				{accounts.length > 0 && (
					<section>
						<h2>{words.accounts}</h2>
						{accounts.map((each) => (
							<AccountName key={each.id} account={each} others={accounts.filter(({ id }) => id !== each.id).map(({ name }) => name)} onRename={(name) => keeper.edit({ kind: 'account', id: each.id, name })} />
						))}
						<p className="quiet">{words.accountsHelp}</p>
					</section>
				)}
			</main>
		);

	const { content } = file;
	const isNew = account !== null && !accounts.some(({ id }) => id === account);
	const taken = isNew && isTaken(newName, accounts.map(({ name }) => name));
	const needsName = isNew && (!newName.trim() || taken);
	const likely = likelyAccount(books, content);
	const elsewhere = account !== null && likely && likely.id !== account ? likely : null;

	function save() {
		if (!review || account === null) return;
		if (isNew) keeper.edit({ kind: 'account', id: account, name: newName.trim() });
		for (const rule of review.rules) if (rule.payee.trim()) keeper.edit({ kind: 'rule', rule: { ...rule, payee: rule.payee.trim() } });
		keeper.edit(importEdit(books, review.rows, device));
		const left = review.rows.filter(isUndecided);
		setDone(added ? words.added(added) : text.notices.saved);
		if (left.length) setReview({ ...review, rows: left, rules: [] });
		else close();
		scrollTo(0, 0);
	}

	const rows = review?.rows ?? [];
	const money = moneyIn(books.budget.currency);
	const viewOf = (month: Month): MonthView => viewMonth(applyEdit(books, { kind: 'start-month', month }), month, thisMonth());
	const views = new Map([...new Set(rows.map(({ date }) => monthOfDay(date)))].map((month) => [month, viewOf(month)]));
	const looks = (row: ReviewRow) => bankRowKey({ ...row.row, copy: 1 });
	const list = (section: ReviewRow['section']) => rows.filter((row) => row.section === section);
	const apply = (key: string, change: RowChange, answer: Answer | null = null) => setReview((before) => before && changeReview(keeper.getState().books, before, key, change, answer));
	function change(key: string, change: RowChange) {
		// A category that was made just now is in the keeper before it is in `books`.
		const question = review && change.choice ? questionAbout(keeper.getState().books, review, key, change.choice) : null;
		if (question) setAsking({ key, change, question });
		else apply(key, change);
	}
	const listOf = (shown: ReviewRow[]) => (
		<ul className="review">
			{shown.map((row) => (
				<Row
					key={row.key}
					view={views.get(monthOfDay(row.date))!}
					money={money}
					row={row}
					alike={rows.filter((each) => looks(each) === looks(row)).length}
					onChange={(changed) => change(row.key, changed)}
					onAdd={books.budget.groups.length ? () => setAdding({ row, item: { kind: 'category', id: null, group: '' } }) : null}
					onAddIncome={() => setAdding({ row, item: { kind: 'income', id: null } })}
				/>
			))}
		</ul>
	);
	const [fresh, entered, leftOut] = [list('new'), list('entered'), list('left-out')];
	const ready = rows.filter(isReady);
	const added = ready.filter(({ choice }) => choice?.kind === 'add').length;
	const undecided = rows.filter(isUndecided).length;
	const uncategorized = rows.filter(lacksCategory).length;
	const isIdle = ready.length + undecided === 0;
	const counts = [review?.already && words.already(review.already), content.pending && words.pending(content.pending), review?.early && words.early(review.early)].filter(Boolean);

	return (
		<main className="page settings">
			{top}
			<section>
				{accounts.length > 0 && (
					<label>
						{words.whichAccount}
						<select value={account === null ? '' : isNew ? NEW_ACCOUNT : account} onChange={({ currentTarget: { value } }) => chooseAccount(content, value === NEW_ACCOUNT ? newId() : value)}>
							<option value="" disabled>
								{words.chooseAccount}
							</option>
							{accounts.map(({ id, name }) => (
								<option key={id} value={id}>
									{name}
								</option>
							))}
							<option value={NEW_ACCOUNT}>{words.newAccount}</option>
						</select>
					</label>
				)}
				{isNew && !isIdle && (
					<label>
						{words.nameAccount}
						<input name="account" value={newName} placeholder={words.accountExample} maxLength={40} autoComplete="off" autoCapitalize="words" onChange={(event) => setNewName(event.currentTarget.value)} />
						{taken && <small className="over">{words.nameTaken}</small>}
					</label>
				)}
				{elsewhere && (
					<p className="problem" role="alert">
						{words.elsewhere(elsewhere.rows, accounts.find(({ id }) => id === elsewhere.id)!.name)}
					</p>
				)}
				<p className="quiet">
					{[words.inFile(content.rows.length + content.pending, file.name), ...counts].join(' ')}
					{review && isIdle && ` ${words.nothingNew}`}
				</p>
				{isIdle && <div className="actions">{chooser}</div>}
			</section>
			{fresh.length > 0 && (
				<div>
					<div className="review-top">
						<h2>{words.toReview(fresh.length)}</h2>
						{uncategorized > 1 && (
							<button type="button" onClick={() => setReview((before) => before && { ...before, rows: restToUnknown(before.rows) })}>
								{words.restToUnknown(uncategorized)}
							</button>
						)}
					</div>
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
			{!isIdle && (
				<div className="dock">
					<div className="move">
						<p className="quiet">{needsName ? words.needsName : undecided > 0 && words.undecided(undecided)}</p>
						<button type="button" onClick={close}>
							{text.cancel}
						</button>
						<button type="button" className="primary" disabled={!ready.length || needsName} onClick={save}>
							{added ? words.add(added) : text.save}
						</button>
					</div>
				</div>
			)}
			{asking && (
				<RuleDialog
					books={books}
					question={asking.question}
					onAnswer={(answer) => {
						apply(asking.key, asking.change, answer);
						setAsking(null);
					}}
					onClose={() => setAsking(null)}
				/>
			)}
			{adding && (
				<ItemDialog
					books={books}
					month={monthOfDay(adding.row.date)}
					item={adding.item}
					onEdit={(edit) => {
						keeper.edit(edit);
						if (edit.kind === 'category' || edit.kind === 'income') change(adding.row.key, { choice: { kind: 'add', line: edit.id } });
					}}
					onMove={null}
					onClose={() => setAdding(null)}
				/>
			)}
		</main>
	);
}
