import { type FormEvent, useState, useSyncExternalStore } from 'react';
import { BackupProblem, backupStatus } from './BackupStatus.tsx';
import { CURRENCIES, DEFAULT_CURRENCY, currencyName } from './currency.ts';
import { canUseCurrency } from './edits.ts';
import type { BudgetKeeper } from './keeper.ts';
import { isInIphoneBrowser } from './setup.ts';
import type { Connection } from './storage.ts';

interface Props {
	connection: Connection;
	keeper: BudgetKeeper;
	onRename: (device: string) => void;
	onDisconnect: () => void;
}

export function SettingsPage({ connection, keeper, onRename, onDisconnect }: Props) {
	const state = useSyncExternalStore(keeper.subscribe, keeper.getState);
	const [device, setDevice] = useState(connection.device);
	const [copied, setCopied] = useState(false);
	const onHomeScreen = matchMedia('(display-mode: standalone)').matches;
	const repo = <a href={`https://github.com/${connection.repo}`}>{connection.repo}</a>;
	const currencies = CURRENCIES.filter((currency) => canUseCurrency(state.books, currency))
		.map((currency) => ({ currency, name: currencyName(currency) }))
		.sort((a, b) => a.name.localeCompare(b.name));
	const clone = `git clone https://github.com/${connection.repo}.git`;

	function rename(event: FormEvent) {
		event.preventDefault();
		if (device.trim()) onRename(device.trim());
	}

	return (
		<main className="page settings">
			<a href="#">Back to your budget</a>
			<h1>Settings</h1>

			<section>
				<h2>This device</h2>
				<form onSubmit={rename}>
					<label>
						Device name
						<span className="field">
							<input name="device" value={device} onChange={(event) => setDevice(event.currentTarget.value)} maxLength={29} required />
							<button type="submit" disabled={!device.trim() || device.trim() === connection.device}>
								Save
							</button>
						</span>
					</label>
				</form>
				<p className="quiet">New transactions show this name. The ones you already entered keep the old one.</p>
			</section>

			<section>
				<h2>Currency</h2>
				<label>
					This budget's currency
					<select name="currency" value={state.books.budget.currency ?? DEFAULT_CURRENCY} onChange={(event) => keeper.edit({ kind: 'currency', currency: event.currentTarget.value })}>
						{currencies.map(({ currency, name }) => (
							<option key={currency} value={currency}>
								{name}
							</option>
						))}
					</select>
				</label>
				<p className="quiet">
					Everyone who uses this budget sees the same currency. Changing it doesn't convert your amounts.
					{currencies.length < CURRENCIES.length && ' Your budget already has amounts, so the list leaves out currencies with a different number of decimals.'}
				</p>
			</section>

			<section>
				<h2>Backup</h2>
				<p>
					<strong role="status">{backupStatus(state)}</strong>. Your budget is in {repo}.
				</p>
				<BackupProblem state={state} connected onRetry={keeper.sync} />
				<div className="actions">
					<button type="button" onClick={keeper.sync} disabled={state.sync.kind === 'running'}>
						Back up now
					</button>
					<a className="button" href="#connect">
						Use a new key
					</a>
				</div>
			</section>

			{!onHomeScreen && (
				<section>
					<h2>Home screen</h2>
					{isInIphoneBrowser(navigator) ? (
						<p>
							Tap Share, then <strong>Add to Home Screen</strong>. The home screen app needs its own key, because Apple keeps its storage apart from Safari's. Use the app after that,
							because Safari forgets a key after about a week without a visit.
						</p>
					) : (
						<p>
							Open your browser's menu and choose <strong>Install</strong> or <strong>Add to home screen</strong>. BudgetTree then opens like an app, even with no signal.
						</p>
					)}
				</section>
			)}

			<section>
				<h2>AI agents</h2>
				<p>
					Your budget is plain files, so an agent such as Claude Code or Codex can answer questions about it and enter purchases from a card statement. Copy your repo to your computer
					with this command, then open the folder in your agent. The rules it needs are already in there.
				</p>
				<pre>{clone}</pre>
				<div className="actions">
					<button type="button" onClick={() => void navigator.clipboard.writeText(clone).then(() => setCopied(true))}>
						{copied ? 'Copied' : 'Copy'}
					</button>
				</div>
				<p className="quiet">The agent uses your own GitHub sign-in, never this device's key. What it reads goes to the company that runs it.</p>
			</section>

			<section>
				<h2>Disconnect</h2>
				<p>This deletes the key and the copy of your budget from this device. The budget stays on GitHub. To make sure nobody can use the key again, delete it on GitHub too.</p>
				<div className="actions">
					<button type="button" className="danger" onClick={onDisconnect}>
						Disconnect
					</button>
					<a className="button" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noreferrer">
						Your keys on GitHub
					</a>
				</div>
			</section>

			<p>
				<a href="#privacy">Privacy</a>
			</p>
		</main>
	);
}
