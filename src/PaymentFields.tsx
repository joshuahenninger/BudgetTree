import type { Transaction } from './files.ts';
import type { Money } from './money.ts';
import type { Payee } from './payees.ts';
import { text } from './text.ts';

/** What someone has typed so far. */
export interface Payment {
	type: Transaction['type'];
	amount: string;
	payee: string;
}

interface Props {
	payment: Payment;
	money: Money;
	/** Payees that match what is typed, most likely first. */
	suggestions: Payee[];
	isInvalid: (field: string) => boolean;
	onChange: (change: Partial<Payment>) => void;
}

const MOST_CHIPS = 5;

/** The first field that still needs something, and what to say about it. Null when they are all filled in. */
export function paymentGap({ type, amount, payee }: Payment, money: Money): { field: string; message: string } | null {
	if (!money.parse(amount)) return { field: 'amount', message: text.transaction.needsAmount(money.format(1250)) };
	if (!payee.trim()) return { field: 'payee', message: type === 'spent' ? text.transaction.needsPayee : text.transaction.needsPayer };
	return null;
}

/** The fields for an amount, which way it went, and who it was to or from. */
export function PaymentFields({ payment: { type, amount, payee }, money, suggestions, isInvalid, onChange }: Props) {
	return (
		<>
			<label>
				{text.transaction.amount}
				<input
					name="amount"
					className="amount"
					value={amount}
					placeholder={money.format(0)}
					aria-invalid={isInvalid('amount') || money.parse(amount) === null}
					inputMode="decimal"
					autoComplete="off"
					enterKeyHint="next"
					onFocus={(event) => event.currentTarget.select()}
					onChange={(event) => onChange({ amount: event.currentTarget.value })}
				/>
			</label>

			<fieldset className="switch">
				<legend>{text.transaction.direction}</legend>
				{(['spent', 'received'] as const).map((each) => (
					<label key={each}>
						<input type="radio" name="type" checked={type === each} onChange={() => onChange({ type: each })} />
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
						aria-invalid={isInvalid('payee')}
						maxLength={80}
						autoComplete="off"
						autoCapitalize="words"
						enterKeyHint="next"
						onChange={(event) => onChange({ payee: event.currentTarget.value })}
					/>
				</label>
				<div className="chips" role="group" aria-label={text.transaction.usedPayees}>
					{suggestions.slice(0, MOST_CHIPS).map(({ name }) => (
						<button key={name} type="button" aria-pressed={name.toLowerCase() === payee.trim().toLowerCase()} onClick={() => onChange({ payee: name })}>
							{name}
						</button>
					))}
				</div>
			</div>
		</>
	);
}
