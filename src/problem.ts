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

export function asProblem(error: unknown): Problem {
	if (error instanceof Problem) return error;
	return new Problem('unexpected', `Something went wrong: ${error instanceof Error ? error.message : String(error)}`);
}
