import { type FormEvent, useState } from 'react';
import { Rich } from './Rich.tsx';
import { checkAccess } from './github.ts';
import { asProblem } from './problem.ts';
import { CONNECT_EXISTING } from './route.ts';
import { githubHome } from './session.ts';
import { NEW_REPO_LINK, YOUR_REPOS_LINK, deviceField, guessDeviceName, isInIphoneBrowser, keyMistake, newKeyLink, repoFromAddress } from './setup.ts';
import { browserShelf } from './shelf.ts';
import { type Connection, saveConnection } from './storage.ts';
import { text } from './text.ts';

interface Props {
	/** The connection that needs a new key, or null to connect this device for the first time. */
	connection: Connection | null;
	/** True for someone whose budget is already on GitHub. */
	existing: boolean;
	onConnected: () => void;
}

const newTab = (href: string) => ({ href, target: '_blank', rel: 'noreferrer' });

export function ConnectPage({ connection, existing, onConnected }: Props) {
	const [address, setAddress] = useState(connection ? `github.com/${connection.repo}` : '');
	const [device, setDevice] = useState(() => connection?.device ?? guessDeviceName(navigator));
	const [key, setKey] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [connecting, setConnecting] = useState(false);
	const deviceName = deviceField(navigator);
	const repo = repoFromAddress(address);
	const words = text.connect;

	async function connect(event: FormEvent) {
		event.preventDefault();
		if (!repo) return setError(words.notARepo);
		const mistake = keyMistake(key.trim());
		if (mistake) return setError(mistake);
		setError(null);
		setConnecting(true);
		try {
			const access = await checkAccess({ repo, key: key.trim() });
			if (!connection) await browserShelf(access.repo).keepBudget(await githubHome(access, !existing).open());
			await saveConnection({ ...access, device: device.trim() });
			onConnected();
		} catch (caught) {
			setError(asProblem(caught).message);
			setConnecting(false);
		}
	}

	return (
		<main className="page">
			<a href="#">{connection ? text.backToYourBudget : words.backToSample}</a>
			<header className="intro">
				<img src="./icon.svg" alt="" width="56" height="56" />
				<h1>BudgetTree</h1>
				<p>{words.tagline}</p>
			</header>

			<form name="connection" onSubmit={connect}>
				<p>{connection ? <Rich>{words.newKeyFor(connection.repo)}</Rich> : existing ? words.introExisting : words.intro}</p>

				{!connection && existing && <p>{words.savedKey}</p>}

				{isInIphoneBrowser(navigator) && (
					<p className="tip">
						<Rich>{words.iphoneFirst}</Rich>
					</p>
				)}

				{/* A password manager reads this to know which saved key the new one replaces. */}
				{connection && <input name="address" autoComplete="username" value={address} readOnly hidden />}

				<ol className="steps">
					{!connection && (
						<li>
							<h2>{existing ? words.repoTitleExisting : words.repoTitle}</h2>
							<p>
								<Rich links={{ newRepo: newTab(NEW_REPO_LINK), yourRepos: newTab(YOUR_REPOS_LINK), existing: { href: CONNECT_EXISTING } }}>{existing ? words.repoStepsExisting : words.repoSteps}</Rich>
							</p>
							<label>
								{words.repoAddress}
								<input
									name="address"
									value={address}
									onChange={(event) => setAddress(event.currentTarget.value)}
									onBlur={() => repo && setAddress(`github.com/${repo}`)}
									placeholder={words.repoExample}
									autoComplete="username"
									autoCapitalize="off"
									autoCorrect="off"
									spellCheck={false}
									inputMode="url"
									required
								/>
							</label>
						</li>
					)}

					<li>
						<h2>{words.deviceTitle}</h2>
						<p>{words.deviceHelp}</p>
						<label>
							{deviceName.label}
							<input id={deviceName.id} name={deviceName.id} value={device} onChange={(event) => setDevice(event.currentTarget.value)} maxLength={29} required />
						</label>
					</li>

					<li>
						<h2>{words.keyTitle}</h2>
						<p>{words.keyHelp}</p>
						{repo ? (
							<p>
								<Rich links={{ newKey: newTab(newKeyLink(repo, device)) }}>{words.keySteps}</Rich>
							</p>
						) : (
							<p className="quiet">{words.keyNeedsRepo}</p>
						)}
						<ul>
							{[words.keyStep1, words.keyStep2, words.keyStep3].map((step) => (
								<li key={step}>
									<Rich>{step}</Rich>
								</li>
							))}
						</ul>
						<label>
							{words.yourKey}
							<input
								name="key"
								type="password"
								value={key}
								onFocus={(event) => event.currentTarget.select()}
								onChange={(event) => setKey(event.currentTarget.value)}
								placeholder="github_pat_…"
								autoComplete="current-password"
								required
							/>
						</label>
						<p className="quiet">{words.saveKey}</p>
						<p className="quiet">{words.keepData}</p>
					</li>
				</ol>

				{error && (
					<p className="error" role="alert">
						{error}
					</p>
				)}
				<button type="submit" className="primary wide" disabled={connecting}>
					{connecting ? words.connecting : words.connect}
				</button>
				<p className="quiet">{words.moreDevices}</p>
				<p>
					<a href="#privacy">{text.privacy}</a>
				</p>
			</form>
		</main>
	);
}
