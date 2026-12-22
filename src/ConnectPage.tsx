import { type FormEvent, useState } from 'react';
import { checkAccess } from './github.ts';
import { asProblem } from './problem.ts';
import { githubHome } from './session.ts';
import { NEW_REPO_LINK, guessDeviceName, isInIphoneBrowser, keyMistake, newKeyLink, repoFromAddress } from './setup.ts';
import { browserShelf } from './shelf.ts';
import { type Connection, saveConnection } from './storage.ts';

interface Props {
	/** The connection that needs a new key, or null to connect this device for the first time. */
	connection: Connection | null;
	onConnected: () => void;
}

export function ConnectPage({ connection, onConnected }: Props) {
	const [address, setAddress] = useState(connection ? `github.com/${connection.repo}` : '');
	const [device, setDevice] = useState(() => connection?.device ?? guessDeviceName(navigator));
	const [key, setKey] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [connecting, setConnecting] = useState(false);
	const repo = repoFromAddress(address);

	async function connect(event: FormEvent) {
		event.preventDefault();
		if (!repo) return setError("That doesn't look like a repo's address. It should look like github.com/yourname/budgettree-data");
		const mistake = keyMistake(key.trim());
		if (mistake) return setError(mistake);
		setError(null);
		setConnecting(true);
		try {
			const access = await checkAccess({ repo, key: key.trim() });
			if (!connection) await browserShelf(access.repo).keepBudget(await githubHome(access).open());
			await saveConnection({ ...access, device: device.trim() });
			onConnected();
		} catch (caught) {
			setError(asProblem(caught).message);
			setConnecting(false);
		}
	}

	return (
		<main className="page">
			<a href="#">{connection ? 'Back to your budget' : 'Back to the sample'}</a>
			<header className="intro">
				<img src="./icon.svg" alt="" width="56" height="56" />
				<h1>BudgetTree</h1>
				<p>Give every dollar a job.</p>
			</header>

			<form onSubmit={connect}>
				{connection ? (
					<p>
						Give this device a new key for <strong>{connection.repo}</strong>. Your budget stays as it is, and so do changes that aren't on GitHub yet.
					</p>
				) : (
					<p>
						Your budget lives in a private repo, which is a folder in your own free GitHub account. BudgetTree has no server, so only you and the people you share that repo with
						can see it. It starts with common categories and no amounts, and nothing from the sample carries over.
					</p>
				)}

				{isInIphoneBrowser(navigator) && (
					<p className="tip">
						<strong>Add BudgetTree to your home screen before you connect.</strong> Tap Share, then <strong>Add to Home Screen</strong>, and connect in the app that appears. Apple
						keeps that app's key apart from Safari's, and Safari forgets a key after about a week without a visit.
					</p>
				)}

				<ol className="steps">
					{!connection && (
						<li>
							<h2>Make a place for your budget</h2>
							<p>
								<a href={NEW_REPO_LINK} target="_blank" rel="noreferrer">
									Make a private repo on GitHub
								</a>
								. Keep it <strong>Private</strong> and select <strong>Create repository</strong>. If your budget already has a repo, paste that repo's address instead.
							</p>
							<label>
								Your repo's address
								<input
									name="address"
									value={address}
									onChange={(event) => setAddress(event.currentTarget.value)}
									placeholder="github.com/yourname/budgettree-data"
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
						<h2>Name this device</h2>
						<p>If you share your budget, the name shows who entered each purchase.</p>
						<label>
							Device name
							<input name="device" value={device} onChange={(event) => setDevice(event.currentTarget.value)} maxLength={29} required />
						</label>
					</li>

					<li>
						<h2>Make a key for this device</h2>
						<p>The key opens only your budget's repo, and it stays on this device.</p>
						{repo ? (
							<p>
								<a href={newKeyLink(repo, device)} target="_blank" rel="noreferrer">
									Make a key on GitHub
								</a>
								. Most of the page is filled in. You do three things:
							</p>
						) : (
							<p className="quiet">Enter your repo's address in step 1 to get the link.</p>
						)}
						<ul>
							<li>
								Under <strong>Repository access</strong>, choose <strong>Only select repositories</strong> and pick your budget's repo.
							</li>
							<li>
								Under <strong>Permissions</strong>, check that <strong>Contents</strong> says <strong>Read and write</strong>.
							</li>
							<li>
								Select <strong>Generate token</strong> and copy the key. GitHub shows it only once.
							</li>
						</ul>
						<label>
							Your key
							<input
								name="key"
								type="password"
								value={key}
								onChange={(event) => setKey(event.currentTarget.value)}
								placeholder="github_pat_…"
								autoComplete="off"
								required
							/>
						</label>
					</li>
				</ol>

				{error && (
					<p className="error" role="alert">
						{error}
					</p>
				)}
				<button type="submit" className="primary wide" disabled={connecting}>
					{connecting ? 'Connecting…' : 'Connect'}
				</button>
				<p className="quiet">
					Make a separate key for each device. To cut a device off, delete its key on GitHub. A spouse doesn't need a GitHub account. Make a second key in yours and paste it on
					their device.
				</p>
				<p>
					<a href="#privacy">Privacy</a>
				</p>
			</form>
		</main>
	);
}
