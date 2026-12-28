// Commands for reading a budget folder without the app. They never change a file.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkFiles } from './check.ts';
import { BUDGET_FILE, RULES_FILE, describeIssue, readBooks } from './files.ts';
import { moneyFlow, viewMonth } from './math.ts';
import { moneyIn } from './money.ts';
import { monthName, thisMonth } from './words.ts';

const HELP = `Run these in your budget folder, or name the folder last.

  summary [month] [folder]   prints a month's numbers, such as: summary 2026-12
  validate [folder]          checks every file for mistakes`;

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? '' : 's'}`;

function readFolder(folder: string): Record<string, string> {
	const monthly = ['months', 'bank', 'orders'].filter((name) => existsSync(join(folder, name)));
	const rules = existsSync(join(folder, RULES_FILE)) ? [RULES_FILE] : [];
	const paths = [BUDGET_FILE, ...rules, ...monthly.flatMap((name) => readdirSync(join(folder, name)).map((file) => `${name}/${file}`))];
	return Object.fromEntries(paths.map((path) => [path, readFileSync(join(folder, path), 'utf8')]));
}

function table(title: string, headings: string[], rows: [string, ...string[]][]): string {
	const lines = [[title, ...headings], ...rows];
	const widths = [title, ...headings].map((_, column) => Math.max(...lines.map((line) => line[column]!.length)));
	return lines.map((line) => line.map((cell, column) => (column ? cell.padStart(widths[column]! + 2) : cell.padEnd(widths[0]!))).join('')).join('\n');
}

function summary(files: Record<string, string>, month: string): string {
	const result = readBooks(files);
	if ('issues' in result) throw new Error(`These files have mistakes:\n${result.issues.map(describeIssue).join('\n')}`);
	const { started, carriedIn: unplanned, leftToBudget, income, groups, unknown } = viewMonth(result.books, month, thisMonth());
	const { received, spent } = moneyFlow(result.books, month);
	const { format } = moneyIn(result.books.budget.currency, 'en-US');
	const differs = income.some(({ planned, counted }) => counted !== planned);
	const parts = [
		`${monthName(month)}\nLeft to budget: ${format(leftToBudget)}${unplanned ? `, with ${format(unplanned)} from last month` : ''}\nReceived: ${format(received)}\nSpent: ${format(spent)}`,
		table(
			'INCOME',
			['Planned', 'Received', ...(differs ? ['Counted'] : [])],
			income.map(({ name, planned, received, counted }) => [name, format(planned), format(received), ...(differs ? [format(counted)] : [])]),
		),
		...groups.map((group) => {
			const moved = group.categories.some(({ movedBack }) => movedBack);
			return table(
				group.name.toUpperCase(),
				['Carried in', ...(moved ? ['Moved back'] : []), 'Planned', 'Spent', 'Left'],
				group.categories.map(({ name, carriedIn, movedBack, planned, spent, left }) => [
					name,
					format(carriedIn),
					...(moved ? [movedBack ? format(movedBack) : ''] : []),
					format(planned),
					format(spent),
					format(left),
				]),
			);
		}),
	];
	if (unknown.count) parts.push(`Unknown: ${format(unknown.left)}. ${count(unknown.count, 'transaction')} through this month ${unknown.count === 1 ? 'needs' : 'need'} a category.`);
	if (!started) parts.splice(1, 0, "This month hasn't been started, so nothing is planned yet.");
	const mistakes = checkFiles(files).length;
	if (mistakes) parts.push(`Warning: these numbers may be wrong. validate finds ${count(mistakes, 'mistake')} in the files.`);
	return parts.join('\n\n');
}

function run([command, ...rest]: string[]): number {
	if (command === 'summary') {
		const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(rest[0] ?? '') ? rest.shift()! : thisMonth();
		console.log(summary(readFolder(rest[0] ?? '.'), month));
		return 0;
	}
	if (command === 'validate') {
		const files = readFolder(rest[0] ?? '.');
		const issues = checkFiles(files);
		console.log(issues.length ? issues.map(describeIssue).join('\n') : `No mistakes in ${count(Object.keys(files).length, 'file')}.`);
		return issues.length ? 1 : 0;
	}
	console.log(HELP);
	return command === undefined || command === 'help' ? 0 : 1;
}

try {
	process.exitCode = run(process.argv.slice(2));
} catch (error) {
	console.error(error instanceof Error && 'code' in error && error.code === 'ENOENT' ? `There is no ${BUDGET_FILE} here. Run this in your budget folder.` : String(error instanceof Error ? error.message : error));
	process.exitCode = 1;
}
