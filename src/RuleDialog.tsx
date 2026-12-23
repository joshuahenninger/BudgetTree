import { Sheet } from './Sheet.tsx';
import type { Books } from './files.ts';
import { moneyIn } from './money.ts';
import type { Answer, Question } from './rules.ts';
import { text } from './text.ts';

interface Props {
	books: Books;
	question: Question;
	/** Null saves the category without a rule. */
	onAnswer: (answer: Answer | null) => void;
	/** Goes back without changing the category. */
	onClose: () => void;
}

const words = text.rules;

/** Asks whether an exact amount from a payee should always get its own category. */
export function RuleDialog({ books, question: { payee, current, answers }, onAnswer, onClose }: Props) {
	const money = moneyIn(books.budget.currency);
	const nameOf = (line: string) => books.budget.categories.find(({ id }) => id === line)?.name ?? text.unknown;

	function name({ rules: [rule, another] }: Answer): string {
		if (!rule || another) return words.both;
		return words.always(money.format(rule.amount), nameOf(rule.line));
	}

	return (
		<Sheet title={current ? words.askChange(payee) : words.ask(payee)} focus="h2" onClose={onClose}>
			{current && <p>{words.current(money.format(current.amount), nameOf(current.line))}</p>}
			<div className="options">
				<ul>
					{answers.map((answer) => (
						<li key={name(answer)}>
							<button type="button" onClick={() => onAnswer(answer)}>
								<span>
									{name(answer)}
									{!current && <small>{answer.others === null ? words.othersAsk : words.others(nameOf(answer.others))}</small>}
								</span>
							</button>
						</li>
					))}
					<li>
						<button type="button" onClick={() => onAnswer(null)}>
							<span>{current ? words.once : words.none}</span>
						</button>
					</li>
				</ul>
			</div>
			<div className="actions">
				<button type="button" onClick={onClose}>
					{text.cancel}
				</button>
			</div>
		</Sheet>
	);
}
