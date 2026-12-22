import { useCallback, useEffect, useState } from 'react';
import { BudgetPage } from './BudgetPage.tsx';
import { ConnectPage } from './ConnectPage.tsx';
import { PrivacyPage } from './PrivacyPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { BudgetKeeper } from './keeper.ts';
import { type Problem, asProblem, needsNewKey } from './problem.ts';
import { useHash } from './route.ts';
import { githubHome, sampleHome } from './session.ts';
import { browserShelf, memoryShelf } from './shelf.ts';
import { type Connection, forgetConnection, forgetSample, loadConnection, onConnectionChange, saveConnection } from './storage.ts';

/** A null connection means this device shows the sample. */
type Screen =
	| { kind: 'opening' }
	| { kind: 'budget'; connection: Connection | null; keeper: BudgetKeeper }
	| { kind: 'blocked'; connection: Connection | null; problem: Problem };

/** People enter a purchase and put the phone away, so a backup can't wait long. */
const BACKUP_DELAY_MS = 5_000;

const openKeeper = (connection: Connection | null) =>
	connection ? BudgetKeeper.open(githubHome(connection), browserShelf(connection.repo), BACKUP_DELAY_MS) : BudgetKeeper.open(sampleHome, memoryShelf(), 0);

/** Keeps the budget backed up while the page is open, when it is put away, and when it is opened again. */
function useBackups(keeper: BudgetKeeper | null) {
	useEffect(() => {
		if (!keeper) return;
		const stop = keeper.start();
		const onVisibility = () => {
			if (!document.hidden || keeper.getState().waiting) void keeper.sync();
		};
		document.addEventListener('visibilitychange', onVisibility);
		addEventListener('online', keeper.sync);
		return () => {
			stop();
			document.removeEventListener('visibilitychange', onVisibility);
			removeEventListener('online', keeper.sync);
		};
	}, [keeper]);
}

export function App() {
	const [screen, setScreen] = useState<Screen>({ kind: 'opening' });
	const hash = useHash();
	useBackups(screen.kind === 'budget' ? screen.keeper : null);

	const open = useCallback(async () => {
		setScreen({ kind: 'opening' });
		const connection = await loadConnection();
		try {
			setScreen({ kind: 'budget', connection, keeper: await openKeeper(connection) });
		} catch (error) {
			setScreen({ kind: 'blocked', connection, problem: asProblem(error) });
		}
	}, []);

	useEffect(() => {
		void open();
		return onConnectionChange(() => location.reload());
	}, [open]);

	useEffect(() => {
		scrollTo(0, 0);
	}, [hash]);

	async function disconnect() {
		const waiting = screen.kind === 'budget' ? screen.keeper.getState().waiting : 0;
		const loss = waiting ? `${waiting === 1 ? 'One change is' : `${waiting} changes are`} not on GitHub yet, and disconnecting deletes ${waiting === 1 ? 'it' : 'them'}.` : 'Your budget stays on GitHub.';
		if (!confirm(`Disconnect this device? ${loss} You will need a new key to connect again.`)) return;
		await forgetConnection();
		// A fresh page has no backup still running that could store the budget here again.
		location.reload();
	}

	async function resetSample() {
		await forgetSample();
		await open();
	}

	function connected() {
		location.hash = '';
		void open();
	}

	if (hash === '#privacy') return <PrivacyPage />;

	if (screen.kind === 'opening')
		return (
			<main className="center" aria-busy="true">
				<p className="quiet">Opening your budget…</p>
			</main>
		);

	const { connection } = screen;
	if (hash === '#connect') return <ConnectPage connection={connection} onConnected={connected} />;


	if (screen.kind === 'blocked')
		return (
			<main className="center">
				<h1>Your budget didn't open</h1>
				<p role="alert">{screen.problem.message}</p>
				<div className="actions">
					<button type="button" className="primary" onClick={open}>
						Try again
					</button>
					{connection && needsNewKey(screen.problem) && (
						<a className="button" href="#connect">
							Use a new key
						</a>
					)}
					<button type="button" onClick={connection ? disconnect : resetSample}>
						{connection ? 'Disconnect' : 'Reset the sample'}
					</button>
				</div>
			</main>
		);

	const { keeper } = screen;
	if (connection && hash === '#settings') {
		const rename = async (device: string) => {
			const renamed = { ...connection, device };
			await saveConnection(renamed);
			setScreen({ kind: 'budget', connection: renamed, keeper });
		};
		return <SettingsPage connection={connection} keeper={keeper} onRename={rename} onDisconnect={disconnect} />;
	}
	return <BudgetPage connection={connection} keeper={keeper} onReset={resetSample} />;
}
