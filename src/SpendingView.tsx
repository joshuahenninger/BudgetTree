import { useState } from 'react';
import { Rich } from './Rich.tsx';
import { type Books, type Month, UNKNOWN } from './files.ts';
import { moneyFlow } from './math.ts';
import { moneyIn } from './money.ts';
import { transactionsHash } from './route.ts';
import { text } from './text.ts';
import { addMonths, monthName, thisMonth } from './words.ts';

interface Props {
	books: Books;
	month: Month;
	/** Plans the next month from what this one spent. */
	onPlan: (isFresh: boolean) => void;
}

/** Where the month's money went, and a way to make a plan from it. */
export function SpendingView({ books, month, onPlan }: Props) {
	const words = text.spending;
	const { currency, categories, freshFrom } = books.budget;
	const money = moneyIn(currency);
	const { received, spent, lines } = moneyFlow(books, month);
	const nameOf = (id: string) => categories.find((each) => each.id === id)?.name ?? text.unknown;
	const next = addMonths(month, 1);
	const nextName = monthName(next);
	const planned = books.months[month]?.planned ?? {};
	// Without a plan, everything that was spent would carry over as overspending.
	const [isFresh, setIsFresh] = useState(() => !categories.some(({ id }) => planned[id]));
	const canStartFresh = freshFrom !== next;

	function difference(): string {
		if (received === spent) return words.even;
		return received > spent ? words.moreIn(money.format(received - spent)) : words.moreOut(money.format(spent - received));
	}

	return (
		<section className="spending" aria-label={words.title}>
			<h2>{words.title}</h2>
			<dl className="flow">
				<div>
					<dt>{text.received}</dt>
					<dd>{money.format(received)}</dd>
				</div>
				<div>
					<dt>{text.spent}</dt>
					<dd>{money.format(spent)}</dd>
				</div>
			</dl>
			{(received !== 0 || spent !== 0) && <p className="quiet">{difference()}</p>}
			{lines.length === 0 && <p className="quiet empty">{words.empty(monthName(month))}</p>}
			{lines.length > 0 && (
				<ul className="lines">
					{lines.map((line) => (
						<li key={line.id}>
							<details>
								<summary>
									<span className={line.id === UNKNOWN ? 'over' : undefined}>
										{nameOf(line.id)}
										<small>{words.purchases(line.count)}</small>
									</span>
									<strong>{money.format(line.spent)}</strong>
								</summary>
								<ul>
									{line.payees.map((payee) => (
										<li key={payee.name}>
											<span>
												{payee.name}
												<small>{words.purchases(payee.count)}</small>
											</span>
											<span>{money.format(payee.spent)}</span>
										</li>
									))}
								</ul>
								<a href={transactionsHash(line.id)}>{words.seeTransactions}</a>
							</details>
						</li>
					))}
				</ul>
			)}
			{lines.length > 0 && next >= thisMonth() && (
				<section className="start">
					<h3>{words.planTitle(nextName)}</h3>
					<p>{words.planHelp(nextName)}</p>
					{month === thisMonth() && <p>{words.notOver(monthName(month))}</p>}
					{lines.some(({ id }) => id === UNKNOWN) && (
						<p>
							<Rich links={{ unknown: { href: transactionsHash(UNKNOWN) } }}>{words.unknownLeftOut}</Rich>
						</p>
					)}
					{canStartFresh && (
						<label className="check">
							<input type="checkbox" checked={isFresh} onChange={(event) => setIsFresh(event.currentTarget.checked)} />
							<span>
								{words.startFresh(nextName)}
								<small>{words.startFreshHelp}</small>
							</span>
						</label>
					)}
					<button type="button" className="primary" onClick={() => onPlan(canStartFresh && isFresh)}>
						{words.plan(nextName)}
					</button>
				</section>
			)}
		</section>
	);
}
