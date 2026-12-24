import { type FormEvent, useRef, useState } from 'react';
import { ItemDialog } from './ItemDialog.tsx';
import { LinePicker, linesFor } from './LinePicker.tsx';
import { PaymentFields, type Payment, paymentGap } from './PaymentFields.tsx';
import { Sheet } from './Sheet.tsx';
import { type Edit, applyEdit } from './edits.ts';
import type { Books, Rule, Transaction } from './files.ts';
import { viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { suggestPayees } from './payees.ts';
import { replacedBy, strayTransactions } from './rules.ts';
import { text } from './text.ts';
import { dayName, thisMonth, today } from './words.ts';

interface Props {
	books: Books;
	/** Null adds a new rule. */
	existing: Rule | null;
	/** Makes a new category, which happens before the rule is saved. */
	onEdit: (edit: Edit) => void;
	/** `moving` has the transactions, by id, that go to the rule's category too. */
	onSave: (rule: Rule, moving: [id: string, transaction: Transaction][]) => void;
	onDelete: (rule: Rule) => void;
	onClose: () => void;
}

const words = text.rules;

/** Adds, changes, or deletes a rule for an exact amount from a payee. */
export function RuleEditor({ books, existing, onEdit, onSave, onDelete, onClose }: Props) {
	const money = moneyIn(books.budget.currency);
	const [payment, setPayment] = useState<Payment>({ type: existing?.type ?? 'spent', amount: existing ? money.format(existing.amount) : '', payee: existing?.payee ?? '' });
	const [line, setLine] = useState(existing?.line ?? '');
	const [movesToo, setMovesToo] = useState(false);
	const [isAdding, setIsAdding] = useState(false);
	const [problem, setProblem] = useState<{ field: string; message: string } | null>(null);
	const form = useRef<HTMLFormElement>(null);

	const month = thisMonth();
	const view = viewMonth(applyEdit(books, { kind: 'start-month', month }), month, month);
	const nameOf = (id: string) => [...books.budget.income, ...books.budget.categories].find((each) => each.id === id)?.name ?? text.unknown;

	const gap = paymentGap(payment, money) ?? (line ? null : { field: 'line', message: text.transaction.chooseCategory });
	const rule: Rule | null = gap ? null : { payee: payment.payee.trim(), type: payment.type, amount: money.parse(payment.amount) ?? 0, line };
	const replaced = rule && replacedBy(books, existing, rule);
	const strays = rule ? strayTransactions(books, rule, month) : [];

	function submit(event: FormEvent) {
		event.preventDefault();
		setProblem(gap);
		if (rule) onSave(rule, movesToo ? strays : []);
		else form.current?.querySelector<HTMLElement>(`[name="${gap?.field}"]`)?.focus();
	}

	return (
		<>
			<Sheet title={existing ? existing.payee : words.new} focus={existing ? 'h2' : 'input'} onClose={onClose}>
				<form ref={form} className="entry" onSubmit={submit} noValidate>
					<PaymentFields
						payment={payment}
						money={money}
						suggestions={suggestPayees(books, payment.type, payment.payee, today())}
						isInvalid={(field) => problem?.field === field}
						onChange={(change) => {
							setPayment({ ...payment, ...change });
							setProblem(null);
						}}
					/>

					<label>
						{text.transaction.category}
						<LinePicker
							label={text.transaction.category}
							value={line}
							lines={linesFor(view, 'spent', existing?.line)}
							money={money}
							hasUnknown={false}
							isInvalid={problem?.field === 'line'}
							onChoose={(value) => {
								setLine(value);
								setProblem(null);
							}}
							onAdd={books.budget.groups.length ? () => setIsAdding(true) : null}
						/>
					</label>

					{replaced && (
						<p className="tip" role="status">
							{words.replaces(money.format(replaced.amount), nameOf(replaced.line))}
						</p>
					)}

					{strays.length > 0 && (
						<label className="check">
							<input type="checkbox" name="move" checked={movesToo} onChange={(event) => setMovesToo(event.currentTarget.checked)} />
							<span>
								{words.moveToo(strays.length, nameOf(line))}
								{strays.map(([id, transaction]) => (
									<small key={id}>
										{dayName(transaction.date)} · {nameOf(transaction.line)}
									</small>
								))}
							</span>
						</label>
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
						{existing && (
							<button type="button" className="danger" onClick={() => onDelete(existing)}>
								{text.delete}
							</button>
						)}
					</div>
				</form>
			</Sheet>
			{isAdding && (
				<ItemDialog
					books={books}
					month={month}
					item={{ kind: 'category', id: null, group: '' }}
					onEdit={(edit) => {
						onEdit(edit);
						if (edit.kind === 'category') setLine(edit.id);
					}}
					onMove={null}
					onClose={() => setIsAdding(false)}
				/>
			)}
		</>
	);
}
