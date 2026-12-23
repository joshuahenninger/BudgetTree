import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BudgetPage } from './BudgetPage.tsx';
import { ConnectPage } from './ConnectPage.tsx';
import { ImportPage } from './ImportPage.tsx';
import { PrivacyPage } from './PrivacyPage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { BudgetKeeper } from './keeper.ts';
import { type Problem, asProblem, needsNewKey } from './problem.ts';
import { CONNECT, CONNECT_EXISTING, useHash } from './route.ts';
import { githubHome, sampleHome } from './session.ts';
import { browserShelf, memoryShelf } from './shelf.ts';
import { type Connection, forgetConnection, forgetSample, loadConnection, onConnectionChange, saveConnection } from './storage.ts';
import { text } from './text.ts';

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

/** Opens each view at its top, except the budget, which comes back to where it was left. */
function useScrollPlace(hash: string) {
	const budget = useRef(0);
	useLayoutEffect(() => {
		scrollTo(0, hash ? 0 : budget.current);
		if (hash) return;
		const remember = () => {
			budget.current = scrollY;
		};
		addEventListener('scroll', remember);
		return () => removeEventListener('scroll', remember);
	}, [hash]);
}

export function App() {
	const [screen, setScreen] = useState<Screen>({ kind: 'opening' });
	const hash = useHash();
	useBackups(screen.kind === 'budget' ? screen.keeper : null);
	useScrollPlace(hash);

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

	async function disconnect() {
		const waiting = screen.kind === 'budget' ? screen.keeper.getState().waiting : 0;
		if (!confirm(text.confirmDisconnect(waiting))) return;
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
				<p className="quiet">{text.opening.opening}</p>
			</main>
		);

	const { connection } = screen;
	if (hash === CONNECT || hash === CONNECT_EXISTING) return <ConnectPage connection={connection} existing={hash === CONNECT_EXISTING} onConnected={connected} />;

	if (screen.kind === 'blocked')
		return (
			<main className="center">
				<h1>{text.opening.failed}</h1>
				<p role="alert">{screen.problem.message}</p>
				<div className="actions">
					<button type="button" className="primary" onClick={open}>
						{text.tryAgain}
					</button>
					{connection && needsNewKey(screen.problem) && (
						<a className="button" href={CONNECT}>
							{text.useNewKey}
						</a>
					)}
					<button type="button" onClick={connection ? disconnect : resetSample}>
						{connection ? text.disconnect : text.budget.resetSample}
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
	if (hash === '#import') return <ImportPage connection={connection} keeper={keeper} />;
	return <BudgetPage connection={connection} keeper={keeper} onReset={resetSample} />;
}
