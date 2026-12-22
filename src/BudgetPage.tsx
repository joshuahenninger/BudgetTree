import { useState } from 'react';
import { renameCategory } from './budget.ts';
import type { Budget } from './files.ts';
import { asProblem } from './problem.ts';
import type { BudgetHome, OpenBudget } from './session.ts';
import type { Connection } from './storage.ts';

interface Props {
	home: BudgetHome;
	/** Null while this device shows the sample. */
	connection: Connection | null;
	opened: OpenBudget;
	leave: { label: string; run: () => void };
}

type Saving = { kind: 'saved' } | { kind: 'saving' } | { kind: 'failed'; message: string };

export function BudgetPage({ home, connection, opened, leave }: Props) {
	const [current, setCurrent] = useState(opened);
	const [saving, setSaving] = useState<Saving>({ kind: 'saved' });
	const { budget, head } = current;

	async function save(next: Budget, message: string) {
		setCurrent({ budget: next, head });
		setSaving({ kind: 'saving' });
		try {
			setCurrent(await home.save(head, next, message));
			setSaving({ kind: 'saved' });
		} catch (caught) {
			const problem = asProblem(caught);
			const latest = problem.kind === 'changed-elsewhere' ? await home.open().catch(() => null) : null;
			setCurrent(latest ?? { budget, head });
			setSaving({ kind: 'failed', message: latest ? `${problem.message} This is the latest version, so make your change again.` : `Not saved. ${problem.message}` });
		}
	}

	function rename(id: string, before: string, name: string) {
		if (name && name !== before) void save(renameCategory(budget, id, name), `Rename ${before} to ${name}`);
	}

	return (
		<main className="page">
			<header className="bar">
				<img src="./icon.svg" alt="" width="28" height="28" />
				<h1>BudgetTree</h1>
				{connection && (
					<p className="quiet" role="status">
						{saving.kind === 'saving' ? 'Saving…' : saving.kind === 'saved' ? 'Saved to GitHub' : 'Not saved'}
					</p>
				)}
			</header>

			{!connection && (
				<aside className="sample">
					<p>
						<strong>This is a sample budget.</strong> Try anything. Your changes stay in this browser.
					</p>
					<a className="button" href="#connect">
						Start your own budget
					</a>
				</aside>
			)}

			{saving.kind === 'failed' && (
				<p className="error" role="alert">
					{saving.message}
				</p>
			)}

			{budget.groups.map((group) => (
				<section key={group.id} className="group">
					<h2>{group.name}</h2>
					<ul>
						{budget.categories
							.filter((category) => category.group === group.id && !category.archived)
							.map((category) => (
								<li key={category.id}>
									<input
										key={category.name}
										aria-label={`Name of ${category.name}`}
										defaultValue={category.name}
										readOnly={saving.kind === 'saving'}
										enterKeyHint="done"
										onKeyDown={(event) => {
											if (event.key === 'Enter') event.currentTarget.blur();
										}}
										onBlur={(event) => {
											const name = event.currentTarget.value.trim();
											if (!name) event.currentTarget.value = category.name;
											rename(category.id, category.name, name);
										}}
									/>
								</li>
							))}
					</ul>
				</section>
			))}

			<footer>
				{connection && (
					<p className="quiet">
						{connection.device} is connected to{' '}
						<a href={`https://github.com/${connection.repo}`} target="_blank" rel="noreferrer">
							{connection.repo}
						</a>
					</p>
				)}
				<button type="button" onClick={leave.run}>
					{leave.label}
				</button>
			</footer>
		</main>
	);
}
