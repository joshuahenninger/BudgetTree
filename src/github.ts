import * as v from 'valibot';
import { Problem } from './problem.ts';

const API = 'https://api.github.com';
const TIMEOUT_MS = 20_000;

export interface RepoAccess {
	/** "owner/name" */
	repo: string;
	branch: string;
	key: string;
}

export interface Snapshot {
	/** The commit this was read at, or null when the repo has no commits. */
	head: string | null;
	/** Every file in the repo. */
	paths: string[];
	/** The text of each JSON file, by path. */
	json: Record<string, string>;
}

const RepoInfo = v.object({ private: v.boolean(), default_branch: v.string() });
const Ref = v.object({ object: v.object({ sha: v.string() }) });
const Commit = v.object({ tree: v.object({ sha: v.string() }) });
const Tree = v.object({ tree: v.array(v.object({ path: v.string(), type: v.string(), sha: v.string() })) });
const Created = v.object({ sha: v.string() });
const FirstCommit = v.object({ commit: v.object({ sha: v.string() }) });

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';

async function send(access: RepoAccess, method: Method, path: string, body?: unknown, accept = 'application/vnd.github+json') {
	try {
		return await fetch(`${API}/repos/${access.repo}${path}`, {
			method,
			cache: 'no-store',
			signal: AbortSignal.timeout(TIMEOUT_MS),
			headers: {
				authorization: `Bearer ${access.key}`,
				accept,
				'x-github-api-version': '2022-11-28',
				...(body === undefined ? {} : { 'content-type': 'application/json' }),
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
	} catch {
		throw new Problem('offline', "Can't reach GitHub. Check your connection, then try again.");
	}
}

function refusal(access: RepoAccess, method: Method, response: Response): Problem {
	const { status, headers } = response;
	if (status === 401) return new Problem('bad-key', "GitHub didn't accept your key. It may have expired or been deleted.");
	if (status === 429 || (status === 403 && (headers.has('retry-after') || headers.get('x-ratelimit-remaining') === '0')))
		return new Problem('busy', 'GitHub is asking us to slow down. Wait a few minutes, then try again.');
	if (status === 403 || status === 404)
		return method === 'GET'
			? new Problem('no-access', `Your key can't open ${access.repo}. Check the address, and check that the key includes that repo.`)
			: new Problem('read-only', `Your key can open ${access.repo} but can't save to it. Set the key's Contents permission to Read and write.`);
	return new Problem('unexpected', `GitHub answered with an error (${status}). Try again in a minute.`);
}

async function call<S extends v.GenericSchema>(access: RepoAccess, method: Method, path: string, schema: S, body?: unknown) {
	const response = await send(access, method, path, body);
	if (!response.ok) throw refusal(access, method, response);
	return v.parse(schema, await response.json());
}

async function readHead(access: RepoAccess): Promise<string | null> {
	const response = await send(access, 'GET', `/git/ref/heads/${access.branch}`);
	// GitHub answers 409 for a repo with no commits, and 404 for a branch that doesn't exist yet.
	if (response.status === 404 || response.status === 409) return null;
	if (!response.ok) throw refusal(access, 'GET', response);
	return v.parse(Ref, await response.json()).object.sha;
}

function toBase64(text: string) {
	let binary = '';
	for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
	return btoa(binary);
}

/**
 * Confirms that the key can read and change a private repo, and finds the repo's main branch.
 * @throws {Problem} When the key is refused, can't save, or the repo is public.
 */
export async function checkAccess({ repo, key }: Pick<RepoAccess, 'repo' | 'key'>): Promise<RepoAccess> {
	const access = { repo, key, branch: 'main' };
	const info = await call(access, 'GET', '', RepoInfo);
	if (!info.private) throw new Problem('public-repo', `${repo} is public, so anyone could read your budget. Make it private on GitHub first.`);
	access.branch = info.default_branch;
	// GitHub describes the person's rights to the repo, not the key's. Storing a blob that no commit
	// uses is the only way to test the key without changing anything. An empty repo refuses blobs, and
	// its first commit tests the key instead.
	if (await readHead(access)) await call(access, 'POST', '/git/blobs', Created, { content: '', encoding: 'utf-8' });
	return access;
}

/** Reads the repo as it is on GitHub now. */
export async function readSnapshot(access: RepoAccess): Promise<Snapshot> {
	const head = await readHead(access);
	if (!head) return { head, paths: [], json: {} };
	const { tree } = await call(access, 'GET', `/git/trees/${head}?recursive=1`, Tree);
	const files = tree.filter((entry) => entry.type === 'blob');
	const json = await Promise.all(
		files
			.filter((file) => file.path.endsWith('.json'))
			.map(async (file) => {
				const response = await send(access, 'GET', `/git/blobs/${file.sha}`, undefined, 'application/vnd.github.raw+json');
				if (!response.ok) throw refusal(access, 'GET', response);
				return [file.path, await response.text()] as const;
			}),
	);
	return { head, paths: files.map((file) => file.path), json: Object.fromEntries(json) };
}

/**
 * Saves files as one commit on top of `parent`, and returns the new commit.
 * @throws {Problem} `changed-elsewhere` when the repo has moved on from `parent`. Nothing is saved.
 */
export async function commitFiles(access: RepoAccess, parent: string | null, files: Record<string, string>, message: string): Promise<string> {
	const changedElsewhere = () => new Problem('changed-elsewhere', 'Your budget changed on another device.');
	let head = parent;
	const waiting = Object.entries(files);

	if (!head) {
		const first = waiting.shift();
		if (!first) throw new Error('There is nothing to save.');
		const [path, text] = first;
		const response = await send(access, 'PUT', `/contents/${path}`, { message, content: toBase64(text), branch: access.branch });
		if (response.status === 409 || response.status === 422) throw changedElsewhere();
		if (!response.ok) throw refusal(access, 'PUT', response);
		head = v.parse(FirstCommit, await response.json()).commit.sha;
		if (!waiting.length) return head;
	}

	const base = await call(access, 'GET', `/git/commits/${head}`, Commit);
	const tree = await call(access, 'POST', '/git/trees', Created, {
		base_tree: base.tree.sha,
		tree: waiting.map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
	});
	const commit = await call(access, 'POST', '/git/commits', Created, { message, tree: tree.sha, parents: [head] });
	const moved = await send(access, 'PATCH', `/git/refs/heads/${access.branch}`, { sha: commit.sha, force: false });
	if (moved.status === 422) throw changedElsewhere();
	if (!moved.ok) throw refusal(access, 'PATCH', moved);
	return commit.sha;
}
