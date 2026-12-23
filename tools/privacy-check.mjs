// Fails when a file bound for this public repo holds an email address, a key, or a real budget.
//   node tools/privacy-check.mjs            every tracked file
//   node tools/privacy-check.mjs --staged   the files staged for commit
import { execFileSync } from 'node:child_process';

const staged = process.argv.includes('--staged');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const RULES = [
	{ what: 'an email address', pattern: /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi, allowed: /@(users\.noreply\.github\.com|example\.(com|org))$|^git@github\.com$/i },
	{ what: 'a GitHub key', pattern: /\b(?:gh[a-z]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g },
	{ what: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
];
const BUDGET_DATA = /(^|\/)((budget|rules)\.json|(months|bank|orders)\/[^/]+\.json|[^/]+\.csv)$/i;
const SAMPLE_DATA = /^(demo|test)\//;

const paths = git(...(staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z'])).split('\0').filter(Boolean);
const problems = [];
for (const path of paths) {
	if (BUDGET_DATA.test(path) && !SAMPLE_DATA.test(path)) problems.push(`${path}: budget data belongs in a private repo`);
	const text = git('show', `:${path}`);
	for (const { what, pattern, allowed } of RULES) {
		if ([...text.matchAll(pattern)].some(([match]) => !allowed?.test(match))) problems.push(`${path}: holds ${what}`);
	}
}

if (problems.length) {
	console.error(`Private data can't go in this public repo:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
	process.exit(1);
}
