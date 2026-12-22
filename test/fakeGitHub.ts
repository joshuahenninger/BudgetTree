// A GitHub that lives in memory, for tests. It answers only the calls that BudgetTree makes, with the
// status codes the real one uses.

interface Options {
	files?: Record<string, string>;
	isPrivate?: boolean;
	keyCan?: 'write' | 'read' | 'nothing';
}

export class FakeGitHub {
	readonly repo = 'sam/budgettree-data';
	keyCan: 'write' | 'read' | 'nothing';
	/** Answers every call with this response instead, when set. */
	outage: (() => Response) | null = null;

	private readonly isPrivate: boolean;
	private head: string | null = null;
	private count = 0;
	private readonly blobs = new Map<string, string>();
	private readonly trees = new Map<string, Record<string, string>>();
	private readonly commits = new Map<string, { tree: string; parent: string | null }>();

	constructor({ files, isPrivate = true, keyCan = 'write' }: Options = {}) {
		this.isPrivate = isPrivate;
		this.keyCan = keyCan;
		if (files) this.head = this.commit(files, null);
	}

	get files(): Record<string, string> {
		if (!this.head) return {};
		const tree = this.trees.get(this.commits.get(this.head)!.tree)!;
		return Object.fromEntries(Object.entries(tree).map(([path, blob]) => [path, this.blobs.get(blob)!]));
	}

	/** How many commits the main branch has. */
	get commitCount(): number {
		let count = 0;
		for (let commit = this.head; commit; commit = this.commits.get(commit)!.parent) count++;
		return count;
	}

	readonly fetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
		if (this.outage) return this.outage();
		const method = init.method ?? 'GET';
		const path = String(url).replace(`https://api.github.com/repos/${this.repo}`, '');
		const body = init.body ? JSON.parse(String(init.body)) : undefined;
		if (this.keyCan === 'nothing') return json(404, { message: 'Not Found' });
		if (method !== 'GET' && this.keyCan === 'read') return json(403, { message: 'Resource not accessible by personal access token' });
		return this.answer(`${method} ${path.split('?')[0]}`, body);
	};

	private answer(call: string, body: any): Response {
		const last = call.split('/').pop()!;
		if (call === 'GET ') return json(200, { private: this.isPrivate, default_branch: 'main' });
		if (call === 'GET /git/ref/heads/main') return this.head ? json(200, { object: { sha: this.head } }) : json(409, { message: 'Git Repository is empty.' });
		if (call.startsWith('GET /git/commits/')) return json(200, { tree: { sha: this.commits.get(last)!.tree } });
		if (call.startsWith('GET /git/trees/')) {
			const tree = this.trees.get(this.commits.get(last)?.tree ?? last)!;
			return json(200, { tree: Object.entries(tree).map(([path, sha]) => ({ path, sha, type: 'blob' })) });
		}
		if (call.startsWith('GET /git/blobs/')) return new Response(this.blobs.get(last)!, { status: 200 });
		if (call.startsWith('PUT /contents/')) {
			if (this.head) return json(422, { message: 'Invalid request. "sha" wasn\'t supplied.' });
			const text = new TextDecoder().decode(Uint8Array.from(atob(body.content), (char) => char.charCodeAt(0)));
			this.head = this.commit({ [call.replace('PUT /contents/', '')]: text }, null);
			return json(201, { commit: { sha: this.head } });
		}
		if (!this.head) return json(409, { message: 'Git Repository is empty.' });
		if (call === 'POST /git/blobs') return json(201, { sha: this.blob(body.content) });
		if (call === 'POST /git/trees') {
			const tree = { ...this.trees.get(body.base_tree) };
			for (const entry of body.tree) tree[entry.path] = this.blob(entry.content);
			return json(201, { sha: this.keep(this.trees, tree) });
		}
		if (call === 'POST /git/commits') return json(201, { sha: this.keep(this.commits, { tree: body.tree, parent: body.parents[0] }) });
		if (call === 'PATCH /git/refs/heads/main') {
			if (this.commits.get(body.sha)!.parent !== this.head) return json(422, { message: 'Update is not a fast forward' });
			this.head = body.sha;
			return json(200, {});
		}
		throw new Error(`The fake GitHub has no answer for ${call}`);
	}

	private keep<T>(shelf: Map<string, T>, item: T): string {
		const id = `sha${++this.count}`;
		shelf.set(id, item);
		return id;
	}

	private blob(text: string) {
		return this.keep(this.blobs, text);
	}

	private commit(files: Record<string, string>, parent: string | null) {
		const tree = Object.fromEntries(Object.entries(files).map(([path, text]) => [path, this.blob(text)]));
		return this.keep(this.commits, { tree: this.keep(this.trees, tree), parent });
	}
}

function json(status: number, body: unknown) {
	return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
