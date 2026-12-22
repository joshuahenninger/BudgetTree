import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { BudgetPage } from './BudgetPage.tsx';
import { ConnectPage } from './ConnectPage.tsx';
import { type Problem, asProblem } from './problem.ts';
import { type OpenBudget, githubHome, sampleHome } from './session.ts';
import { type Connection, forgetConnection, forgetSample, loadConnection } from './storage.ts';

/** A null connection means this device shows the sample. */
type Screen =
	| { kind: 'opening' }
	| { kind: 'budget'; connection: Connection | null; opened: OpenBudget }
	| { kind: 'blocked'; connection: Connection | null; problem: Problem };

function onHashChange(listener: () => void) {
	addEventListener('hashchange', listener);
	return () => removeEventListener('hashchange', listener);
}

const homeOf = (connection: Connection | null) => (connection ? githubHome(connection) : sampleHome);

export function App() {
	const [screen, setScreen] = useState<Screen>({ kind: 'opening' });
	const atConnect = useSyncExternalStore(onHashChange, () => location.hash === '#connect');

	const open = useCallback(async () => {
		setScreen({ kind: 'opening' });
		const connection = await loadConnection();
		try {
			setScreen({ kind: 'budget', connection, opened: await homeOf(connection).open() });
		} catch (error) {
			setScreen({ kind: 'blocked', connection, problem: asProblem(error) });
		}
	}, []);

	useEffect(() => {
		void open();
	}, [open]);

	useEffect(() => {
		scrollTo(0, 0);
	}, [atConnect]);

	async function disconnect() {
		if (!confirm('Disconnect this device? Your budget stays on GitHub. You will need a new key to connect again.')) return;
		await forgetConnection();
		await open();
	}

	async function resetSample() {
		await forgetSample();
		await open();
	}

	function connected(connection: Connection, opened: OpenBudget) {
		location.hash = '';
		setScreen({ kind: 'budget', connection, opened });
	}

	if (screen.kind === 'opening')
		return (
			<main className="center" aria-busy="true">
				<p className="quiet">Opening your budget…</p>
			</main>
		);

	const { connection } = screen;
	if (!connection && atConnect) return <ConnectPage onConnected={connected} />;

	const leave = connection ? { label: 'Disconnect', run: disconnect } : { label: 'Reset the sample', run: resetSample };

	if (screen.kind === 'blocked')
		return (
			<main className="center">
				<h1>Your budget didn't open</h1>
				<p role="alert">{screen.problem.message}</p>
				<div className="actions">
					<button type="button" className="primary" onClick={open}>
						Try again
					</button>
					<button type="button" onClick={leave.run}>
						{leave.label}
					</button>
				</div>
			</main>
		);

	return <BudgetPage key={connection?.repo ?? 'sample'} home={homeOf(connection)} connection={connection} opened={screen.opened} leave={leave} />;
}
