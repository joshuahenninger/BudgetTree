import { type FormEvent, useRef, useState } from 'react';
import { Sheet } from './Sheet.tsx';
import { applyEdit, editTime, findTransaction, newId } from './edits.ts';
import { type Books, type Transaction, monthOfDay } from './files.ts';
import { type IncomeView, viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { likelyIncome, suggestPayees } from './payees.ts';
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
	onSave: (id: string, transaction: Transaction) => void;
	onDelete: (id: string, transaction: Transaction) => void;
	onClose: () => void;
}

const MOST_CHIPS = 5;

export function TransactionDialog({ books, id, open, device, onSave, onDelete, onClose }: Props) {
	const money = moneyIn(books.budget.currency);
	const existing = id === null ? undefined : findTransaction(books, id);
	const [type, setType] = useState<Transaction['type']>(existing?.type ?? (books.budget.income.some((source) => source.id === open) ? 'received' : 'spent'));
	const [amount, setAmount] = useState(existing ? money.format(existing.amount) : '');
	const [payee, setPayee] = useState(existing?.payee ?? '');
	// Null until someone picks a category. Until then, the payee decides it.
	const [picked, setPicked] = useState(existing?.line ?? open);
	const [date, setDate] = useState(existing?.date ?? today());
	const [note, setNote] = useState(existing?.note ?? '');
	const [problem, setProblem] = useState<{ field: string; message: string } | null>(null);
	const form = useRef<HTMLFormElement>(null);

	const month = monthOfDay(date || today());
	const view = viewMonth(applyEdit(books, { kind: 'start-month', month }), month, thisMonth());
	const offered = <T extends { id: string; archived: boolean }>(lines: T[]) => lines.filter((line) => !line.archived || line.id === existing?.line);
	const income = type === 'received' ? offered(view.income) : [];
	const groups = view.groups.map((group) => ({ ...group, categories: offered(group.categories) })).filter(({ categories }) => categories.length);

	const suggestions = suggestPayees(books, type, payee, today());
	const same = suggestions.find(({ name }) => name.toLowerCase() === payee.trim().toLowerCase());
	const typed = money.parse(amount);
	const paysIncome = books.budget.income.some((source) => source.id === same?.line);
	const likely = paysIncome ? likelyIncome(books, payee, typed ?? 0, income) : null;
	const nameOf = ({ name, planned, received }: IncomeView) => {
		if (received) return text.transaction.incomeReceived(name, money.format(received));
		return planned ? text.transaction.incomeExpected(name, money.format(planned)) : name;
	};
	const choices = new Set([...income, ...groups.flatMap(({ categories }) => categories)].map((each) => each.id));
	const line = [picked, likely, same?.line].find((each) => each && choices.has(each)) ?? '';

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
		onSave(id ?? newId(), {
			type,
			date,
			amount: typed ?? 0,
			line,
			payee: payee.trim(),
			...(note.trim() ? { note: note.trim() } : {}),
			by: existing?.by ?? device,
			edited: editTime(existing),
		});
	}

	const invalid = (field: string) => problem?.field === field;

	return (
		<Sheet title={existing ? existing.payee : text.transaction.new} typing={!existing} onClose={onClose}>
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
					<select name="line" value={line} aria-invalid={invalid('line')} onChange={(event) => setPicked(event.currentTarget.value)}>
						<option value="" disabled>
							{text.transaction.chooseCategory}
						</option>
						{income.length > 0 && (
							<optgroup label={text.income}>
								{income.map((each) => (
									<option key={each.id} value={each.id}>
										{nameOf(each)}
									</option>
								))}
							</optgroup>
						)}
						{groups.map((group) => (
							<optgroup key={group.id} label={group.id ? group.name : text.plan.other}>
								{group.categories.map((each) => (
									<option key={each.id} value={each.id}>
										{text.transaction.categoryLeft(each.name, money.format(each.left))}
									</option>
								))}
							</optgroup>
						))}
					</select>
				</label>

				<div className="pair">
					<label>
						{text.transaction.date}
						<input type="date" name="date" value={date} aria-invalid={invalid('date')} onChange={(event) => setDate(event.currentTarget.value)} />
					</label>
					<label>
						{text.transaction.note}
						<input name="note" value={note} maxLength={200} autoComplete="off" onChange={(event) => setNote(event.currentTarget.value)} />
					</label>
				</div>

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
}
