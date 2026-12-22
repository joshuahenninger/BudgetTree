import { text } from './text.ts';

export type ProblemKind =
	| 'offline'
	| 'bad-key'
	| 'no-access'
	| 'read-only'
	| 'busy'
	| 'changed-elsewhere'
	| 'public-repo'
	| 'wrong-repo'
	| 'bad-file'
	| 'unexpected';

/** A failure whose message is written for the person using the app. */
export class Problem extends Error {
	readonly kind: ProblemKind;

	constructor(kind: ProblemKind, message: string) {
		super(message);
		this.name = 'Problem';
		this.kind = kind;
	}
}

/** True when a new key would fix it. */
export const needsNewKey = ({ kind }: Problem) => kind === 'bad-key' || kind === 'no-access' || kind === 'read-only';

export function asProblem(error: unknown): Problem {
	if (error instanceof Problem) return error;
	return new Problem('unexpected', text.problems.unexpected(error instanceof Error ? error.message : String(error)));
}
