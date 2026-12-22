import { useState } from 'react';
import type { Cents } from './files.ts';
import { formatMoney, parseMoney } from './words.ts';

interface Props {
	label: string;
	value: Cents;
	onSave: (amount: Cents) => void;
}

/** An amount that saves when you leave the field. Enter also moves to the next amount on the page. */
export function MoneyField({ label, value, onSave }: Props) {
	// The text while someone is typing. Null means the field shows the saved amount.
	const [text, setText] = useState<string | null>(null);
	const wrong = text !== null && parseMoney(text) === null;

	function finish() {
		if (text === null) return;
		const amount = parseMoney(text);
		if (amount === null) return;
		setText(null);
		if (amount !== value) onSave(amount);
	}

	return (
		<input
			className="money"
			data-amount
			aria-label={label}
			aria-invalid={wrong}
			title={wrong ? 'Enter an amount such as 250 or 19.99' : undefined}
			inputMode="decimal"
			autoComplete="off"
			enterKeyHint="next"
			value={text ?? formatMoney(value)}
			onFocus={(event) => event.currentTarget.select()}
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
	);
}
