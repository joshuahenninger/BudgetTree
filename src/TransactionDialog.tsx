import { type FormEvent, useRef, useState } from 'react';
import { ItemDialog } from './ItemDialog.tsx';
import { LinePicker, linesFor } from './LinePicker.tsx';
import { RuleDialog } from './RuleDialog.tsx';
import { Sheet } from './Sheet.tsx';
import { type Edit, applyEdit, editTime, findTransaction, newId } from './edits.ts';
import { type Books, type Transaction, UNKNOWN, monthOfDay, ruleKey } from './files.ts';
import { viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { likelyIncome, suggestPayees } from './payees.ts';
import { accountOf } from './review.ts';
import { type Question, activeRules, questionFor } from './rules.ts';
import { text } from './text.ts';
import { thisMonth, today } from './words.ts';

interface Props {
	books: Books;
	/** Null adds a new transaction. */
	id: string | null;
	/** The category or income source whose transactions are open, which a new one starts with. */
	open: string | null;
	/** The name to put on a new transaction. */
	device: string;
	/** Makes a new category or a rule, which happens before the transaction is saved. */
	onEdit: (edit: Edit) => void;
	onSave: (id: string, transaction: Transaction) => void;
	onDelete: (id: string, transaction: Transaction) => void;
	onClose: () => void;
}

const MOST_CHIPS = 5;

export function TransactionDialog({ books, id, open, device, onEdit, onSave, onDelete, onClose }: Props) {
	const money = moneyIn(books.budget.currency);
	const existing = id === null ? undefined : findTransaction(books, id);
	const account = id === null ? null : accountOf(books, id);
	const isLine = (line: string) => [...books.budget.income, ...books.budget.categories].some((each) => each.id === line);
	const [type, setType] = useState<Transaction['type']>(existing?.type ?? (books.budget.income.some((source) => source.id === open) ? 'received' : 'spent'));
	const [amount, setAmount] = useState(existing ? money.format(existing.amount) : '');
	const [payee, setPayee] = useState(existing?.payee ?? '');
	// Null until someone picks a category. Until then, the payee and the amount decide it.
	const [picked, setPicked] = useState(existing ? (isLine(existing.line) ? existing.line : UNKNOWN) : open);
	const [isAdding, setIsAdding] = useState(false);
	/** The transaction that waits for an answer before it is saved. */
	const [asking, setAsking] = useState<{ id: string; transaction: Transaction; question: Question } | null>(null);
	const [date, setDate] = useState(existing?.date ?? today());
	const [note, setNote] = useState(existing?.note ?? '');
	const [problem, setProblem] = useState<{ field: string; message: string } | null>(null);
	const form = useRef<HTMLFormElement>(null);

	const month = monthOfDay(date || today());
	const view = viewMonth(applyEdit(books, { kind: 'start-month', month }), month, thisMonth());
	const { income, groups } = linesFor(view, type, existing?.line);

	const suggestions = suggestPayees(books, type, payee, today());
	const same = suggestions.find(({ name }) => name.toLowerCase() === payee.trim().toLowerCase());
	const typed = money.parse(amount);
	const ruled = activeRules(books).get(ruleKey({ type, payee, amount: typed ?? 0 }));
	const paysIncome = books.budget.income.some((source) => source.id === same?.line);
	const likely = paysIncome ? likelyIncome(books, payee, typed ?? 0, income) : null;
	const choices = new Set([...income, ...groups.flatMap(({ categories }) => categories)].map((each) => each.id));
	const line = picked === UNKNOWN ? UNKNOWN : ([picked, ruled, likely, same?.line].find((each) => each && choices.has(each)) ?? '');

	function firstGap() {
		if (!typed) return { field: 'amount', message: text.transaction.needsAmount(money.format(1250)) };
		if (!payee.trim()) return { field: 'payee', message: type === 'spent' ? text.transaction.needsPayee : text.transaction.needsPayer };
		if (!line) return { field: 'line', message: text.transaction.needsCategory };
		return date ? null : { field: 'date', message: text.transaction.needsDate };
	}

	function submit(event: FormEvent) {
		event.preventDefault();
		const gap = firstGap();
		setProblem(gap);
		if (gap) return form.current?.querySelector<HTMLElement>(`[name="${gap.field}"]`)?.focus();
		const savedId = id ?? newId();
		const transaction: Transaction = {
			type,
			date,
			amount: typed ?? 0,
			line,
			payee: payee.trim(),
			...(note.trim() ? { note: note.trim() } : {}),
			by: existing?.by ?? device,
			edited: editTime(existing),
		};
		const question = existing?.line === line ? null : questionFor(books, savedId, transaction);
		if (question) setAsking({ id: savedId, transaction, question });
		else onSave(savedId, transaction);
	}

	const invalid = (field: string) => problem?.field === field;

	const sheet = (
		<Sheet title={existing ? existing.payee : text.transaction.new} focus={existing ? 'h2' : 'input'} onClose={onClose}>
			<form ref={form} className="entry" onSubmit={submit} onChange={() => setProblem(null)} noValidate>
				<label>
					{text.transaction.amount}
					<input
						name="amount"
						className="amount"
						value={amount}
						placeholder={money.format(0)}
						aria-invalid={invalid('amount') || typed === null}
						inputMode="decimal"
						autoComplete="off"
						enterKeyHint="next"
						onFocus={(event) => event.currentTarget.select()}
						onChange={(event) => setAmount(event.currentTarget.value)}
					/>
				</label>

				<fieldset className="switch">
					<legend>{text.transaction.direction}</legend>
					{(['spent', 'received'] as const).map((each) => (
						<label key={each}>
							<input type="radio" name="type" checked={type === each} onChange={() => setType(each)} />
							{text[each]}
						</label>
					))}
				</fieldset>

				<div className="payee">
					<label>
						{text.transaction.payee}
						<input
							name="payee"
							value={payee}
							aria-invalid={invalid('payee')}
							maxLength={80}
							autoComplete="off"
							autoCapitalize="words"
							enterKeyHint="next"
							onChange={(event) => setPayee(event.currentTarget.value)}
						/>
					</label>
					<div className="chips" role="group" aria-label={text.transaction.usedPayees}>
						{suggestions.slice(0, MOST_CHIPS).map(({ name }) => (
							<button
								key={name}
								type="button"
								aria-pressed={name === same?.name}
								onClick={() => {
									setPayee(name);
									setProblem(null);
								}}
							>
								{name}
							</button>
						))}
					</div>
				</div>

				<label>
					{text.transaction.category}
					<LinePicker
						label={text.transaction.category}
						value={line}
						lines={{ income, groups }}
						money={money}
						isInvalid={invalid('line')}
						onChoose={(value) => {
							setPicked(value);
							setProblem(null);
						}}
						onAdd={books.budget.groups.length ? () => setIsAdding(true) : null}
					/>
				</label>

				<label>
					{text.transaction.note}
					<input name="note" value={note} maxLength={200} autoComplete="off" autoCapitalize="sentences" onChange={(event) => setNote(event.currentTarget.value)} />
				</label>

				<label className="side">
					{text.transaction.date}
					<input type="date" name="date" value={date} aria-invalid={invalid('date')} onChange={(event) => setDate(event.currentTarget.value)} />
				</label>

				{account && (
					<p className="account">
						<span>{text.transaction.account}</span> <strong>{account.name}</strong>
					</p>
				)}

				{problem && (
					<p className="problem" role="alert">
						{problem.message}
					</p>
				)}

				<div className="actions">
					<button type="submit" className="primary">
						{text.save}
					</button>
					<button type="button" onClick={onClose}>
						{text.cancel}
					</button>
					{id !== null && existing && (
						<button type="button" className="danger" onClick={() => onDelete(id, existing)}>
							{text.delete}
						</button>
					)}
				</div>
				{existing && <p className="quiet">{text.transaction.enteredOn(existing.by)}</p>}
			</form>
		</Sheet>
	);

	return (
		<>
			{sheet}
			{asking && (
				<RuleDialog
					books={books}
					question={asking.question}
					onAnswer={(answer) => {
						answer?.rules.forEach((rule) => onEdit({ kind: 'rule', rule }));
						onSave(asking.id, asking.transaction);
					}}
					onClose={() => setAsking(null)}
				/>
			)}
			{isAdding && (
				<ItemDialog
					books={books}
					month={month}
					item={{ kind: 'category', id: null, group: '' }}
					onEdit={(edit) => {
						onEdit(edit);
						if (edit.kind === 'category') setPicked(edit.id);
					}}
					onMove={null}
					onClose={() => setIsAdding(false)}
				/>
			)}
		</>
	);
}
