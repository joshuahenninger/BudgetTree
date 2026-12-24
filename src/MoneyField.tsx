import { type MouseEvent, useRef, useState } from 'react';
import type { Amount } from './files.ts';
import type { Money } from './money.ts';
import { text as words } from './text.ts';

interface Props {
	label: string;
	money: Money;
	value: Amount;
	onSave: (amount: Amount) => void;
	/** A button that shows over the field while someone is in it and hasn't typed yet. */
	offer?: { label: string; onAccept: () => void } | null;
}

/** An amount that saves when you leave the field. Enter also moves to the next amount on the page. */
export function MoneyField({ label, money, value, onSave, offer }: Props) {
	// The text while someone is typing. Null means the field shows the saved amount.
	const [text, setText] = useState<string | null>(null);
	const wrong = text !== null && money.parse(text) === null;
	const [isEmptied, setEmptied] = useState(false);
	const field = useRef<HTMLInputElement>(null);

	/*
	    12/24/26 - JMH

	    Typing should replace the amount. Selecting it does that, but on Android a
	    selection made by a tap also opens the copy and paste menu, right over the
	    button above the field. An empty field has nothing to select, and the
	    placeholder still shows the amount.

	    Reason: Keep Android's copy and paste menu off the button.
	*/
	function start(input: HTMLInputElement) {
		if (matchMedia('(pointer: coarse)').matches) setEmptied(true);
		else input.select();
	}

	function finish() {
		setEmptied(false);
		if (text === null) return;
		const amount = money.parse(text);
		if (amount === null) return;
		setText(null);
		if (amount !== value) onSave(amount);
	}

	function accept(event: MouseEvent<HTMLButtonElement>) {
		// The button goes away, so someone on a keyboard goes back to the field. A tap leaves it, which closes a phone's keyboard.
		if (document.activeElement === event.currentTarget) field.current?.focus();
		else field.current?.blur();
		offer?.onAccept();
	}

	return (
		<>
			<input
				ref={field}
				className="money"
				data-amount
				aria-label={label}
				aria-invalid={wrong}
				title={wrong ? words.plan.amountHelp(money.format(1250)) : undefined}
				inputMode="decimal"
				autoComplete="off"
				enterKeyHint="next"
				value={text ?? (isEmptied ? '' : money.format(value))}
				placeholder={money.format(text === null ? value : 0)}
				onFocus={(event) => start(event.currentTarget)}
				onChange={(event) => setText(event.currentTarget.value)}
				onBlur={finish}
				onKeyDown={(event) => {
					if (event.key === 'Escape') setText(null);
					if (event.key !== 'Enter') return;
					const fields = [...document.querySelectorAll<HTMLInputElement>('[data-amount]')];
					const next = fields[fields.indexOf(event.currentTarget) + 1];
					if (next) next.focus();
					else event.currentTarget.blur();
				}}
			/>
			{offer && text === null && (
				// The button only shows while the field has the focus, so a press must not take it away.
				<button type="button" className="offer" onMouseDown={(event) => event.preventDefault()} onClick={accept}>
					{offer.label}
				</button>
			)}
		</>
	);
}
