import { type FormEvent, useState, useSyncExternalStore } from 'react';
import { BackupProblem, backupStatus } from './BackupStatus.tsx';
import { LanguageSelect } from './LanguageSelect.tsx';
import { Rich } from './Rich.tsx';
import { CURRENCIES, DEFAULT_CURRENCY } from './currency.ts';
import { canUseCurrency } from './edits.ts';
import { ruleKey } from './files.ts';
import type { BudgetKeeper } from './keeper.ts';
import { LANGUAGE } from './language.ts';
import { moneyIn } from './money.ts';
import { CONNECT } from './route.ts';
import { isInIphoneBrowser } from './setup.ts';
import type { Connection } from './storage.ts';
import { text } from './text.ts';
import { currencyName } from './words.ts';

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
	const currencies = CURRENCIES.filter((currency) => canUseCurrency(state.books, currency))
		.map((currency) => ({ currency, name: currencyName(currency) }))
		.sort((a, b) => a.name.localeCompare(b.name, LANGUAGE));
	const clone = `git clone https://github.com/${connection.repo}.git`;
	const words = text.settings;
	const money = moneyIn(state.books.budget.currency);
	const nameOf = (line: string) => state.books.budget.categories.find(({ id }) => id === line)?.name ?? text.unknown;

	function rename(event: FormEvent) {
		event.preventDefault();
		if (device.trim()) onRename(device.trim());
	}

	return (
		<main className="page settings">
			<a href="#">{text.backToYourBudget}</a>
			<h1>{words.settings}</h1>

			<section>
				<h2>{words.thisDevice}</h2>
				<form onSubmit={rename}>
					<label>
						{text.deviceName}
						<span className="field">
							<input name="device" value={device} onChange={(event) => setDevice(event.currentTarget.value)} maxLength={29} required />
							<button type="submit" disabled={!device.trim() || device.trim() === connection.device}>
								{text.save}
							</button>
						</span>
					</label>
				</form>
				<p className="quiet">{words.deviceHelp}</p>
				<label>
					{text.language}
					<LanguageSelect />
				</label>
			</section>

			<section>
				<h2>{words.currency}</h2>
				<label>
					{words.currencyLabel}
					<select name="currency" value={state.books.budget.currency ?? DEFAULT_CURRENCY} onChange={(event) => keeper.edit({ kind: 'currency', currency: event.currentTarget.value })}>
						{currencies.map(({ currency, name }) => (
							<option key={currency} value={currency}>
								{name}
							</option>
						))}
					</select>
				</label>
				<p className="quiet">
					{words.currencyHelp}
					{currencies.length < CURRENCIES.length && ` ${words.currencyLimit}`}
				</p>
			</section>

			{state.books.rules.length > 0 && (
				<section>
					<h2>{words.rules}</h2>
					<p className="quiet">{words.rulesHelp}</p>
					<ul className="rules">
						{state.books.rules.map((rule) => {
							const amount = `${rule.type === 'received' ? '+' : ''}${money.format(rule.amount)}`;
							return (
								<li key={ruleKey(rule)}>
									<span>
										{rule.payee}
										<small>{text.rules.always(amount, nameOf(rule.line))}</small>
									</span>
									<button type="button" className="danger" aria-label={words.deleteRule(rule.payee, amount)} onClick={() => keeper.edit({ kind: 'delete-rule', rule })}>
										{text.delete}
									</button>
								</li>
							);
						})}
					</ul>
				</section>
			)}

			<section>
				<h2>{words.backup}</h2>
				<p role="status">
					<Rich links={{ repo: { href: `https://github.com/${connection.repo}` } }}>{words.backupStatus(backupStatus(state), connection.repo)}</Rich>
				</p>
				<BackupProblem state={state} connected onRetry={keeper.sync} />
				<div className="actions">
					<button type="button" onClick={keeper.sync} disabled={state.sync.kind === 'running'}>
						{words.backUpNow}
					</button>
					<a className="button" href={CONNECT}>
						{text.useNewKey}
					</a>
				</div>
			</section>

			{!onHomeScreen && (
				<section>
					<h2>{words.homeScreen}</h2>
					<p>
						<Rich>{isInIphoneBrowser(navigator) ? words.homeScreenIphone : words.homeScreenOther}</Rich>
					</p>
				</section>
			)}

			<section>
				<h2>{text.aiAgents}</h2>
				<p>{words.agents}</p>
				<pre>{clone}</pre>
				<div className="actions">
					<button type="button" onClick={() => void navigator.clipboard.writeText(clone).then(() => setCopied(true))}>
						{copied ? words.copied : words.copy}
					</button>
				</div>
				<p className="quiet">{words.agentsPrivacy}</p>
			</section>

			<section>
				<h2>{text.disconnect}</h2>
				<p>{words.disconnectHelp}</p>
				<div className="actions">
					<button type="button" className="danger" onClick={onDisconnect}>
						{text.disconnect}
					</button>
					<a className="button" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noreferrer">
						{words.yourKeys}
					</a>
				</div>
			</section>

			<p>
				<a href="#privacy">{text.privacy}</a>
			</p>
		</main>
	);
}
