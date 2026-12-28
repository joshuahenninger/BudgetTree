import { type FormEvent, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { BackupProblem, backupStatus } from './BackupStatus.tsx';
import { LanguageSelect } from './LanguageSelect.tsx';
import { Rich } from './Rich.tsx';
import { RuleEditor } from './RuleEditor.tsx';
import { CURRENCIES, DEFAULT_CURRENCY } from './currency.ts';
import { canUseCurrency } from './edits.ts';
import { type Rule, type Transaction, ruleKey } from './files.ts';
import type { BudgetKeeper } from './keeper.ts';
import { LANGUAGE } from './language.ts';
import { moneyIn } from './money.ts';
import { CONNECT } from './route.ts';
import { ruleEdits } from './rules.ts';
import { isInIphoneBrowser } from './setup.ts';
import type { Connection } from './storage.ts';
import { text } from './text.ts';
import { currencyName, monthName } from './words.ts';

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
	/** The open rule editor, where a null rule is a new one. */
	const [editing, setEditing] = useState<{ rule: Rule | null } | null>(null);
	const [moved, setMoved] = useState<string | null>(null);
	const onHomeScreen = matchMedia('(display-mode: standalone)').matches;
	const currencies = CURRENCIES.filter((currency) => canUseCurrency(state.books, currency))
		.map((currency) => ({ currency, name: currencyName(currency) }))
		.sort((a, b) => a.name.localeCompare(b.name, LANGUAGE));
	const clone = `git clone https://github.com/${connection.repo}.git`;
	const words = text.settings;
	const { freshFrom } = state.books.budget;
	const money = moneyIn(state.books.budget.currency);
	const nameOf = (line: string) => state.books.budget.categories.find(({ id }) => id === line)?.name ?? text.unknown;
	const rules = state.books.rules.toSorted((a, b) => a.payee.localeCompare(b.payee, LANGUAGE) || a.amount - b.amount);

	function rename(event: FormEvent) {
		event.preventDefault();
		if (device.trim()) onRename(device.trim());
	}

	function openRule(rule: Rule | null) {
		setMoved(null);
		setEditing({ rule });
	}

	function saveRule(rule: Rule, moving: [id: string, transaction: Transaction][]) {
		ruleEdits(editing?.rule ?? null, rule, moving).forEach(keeper.edit);
		if (moving.length) setMoved(text.rules.moved(moving.length, nameOf(rule.line)));
		setEditing(null);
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

			{freshFrom && (
				<section>
					<h2>{words.freshStart}</h2>
					<p>{words.freshStartHelp(monthName(freshFrom))}</p>
					<div className="actions">
						<button type="button" onClick={() => keeper.edit({ kind: 'fresh-start', month: null })}>
							{words.carryAgain}
						</button>
					</div>
				</section>
			)}

			<section>
				<h2>{words.rules}</h2>
				<p className="quiet">{words.rulesHelp}</p>
				<div>
					<div className="actions">
						<button type="button" onClick={() => openRule(null)}>
							{words.addRule}
						</button>
					</div>
					<div role="status">{moved && <p className="tip">{moved}</p>}</div>
				</div>
				{rules.length > 0 && (
					<div className="options">
						<ul>
							{rules.map((rule) => (
								<li key={ruleKey(rule)}>
									<button type="button" onClick={() => openRule(rule)}>
										<span>
											{rule.payee}
											<small>{text.rules.always(`${rule.type === 'received' ? '+' : ''}${money.format(rule.amount)}`, nameOf(rule.line))}</small>
										</span>
									</button>
								</li>
							))}
						</ul>
					</div>
				)}
				{editing &&
					createPortal(
						<RuleEditor
							books={state.books}
							existing={editing.rule}
							onEdit={keeper.edit}
							onSave={saveRule}
							onDelete={(rule) => {
								keeper.edit({ kind: 'delete-rule', rule });
								setEditing(null);
							}}
							onClose={() => setEditing(null)}
						/>,
						document.body,
					)}
			</section>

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
