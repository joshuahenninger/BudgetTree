import { text } from './text.ts';

export const NEW_REPO_LINK = 'https://github.com/new?name=budgettree-data&visibility=private';
/** A list of every repo that the person who is signed in has. */
export const YOUR_REPOS_LINK = 'https://github.com/settings/repositories';

/** Finds "owner/name" in a repo's address, or returns null when it isn't one. */
export function repoFromAddress(address: string): string | null {
	const match = address.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
	return match ? `${match[1]}/${match[2]}` : null;
}

/** GitHub's new-key page, with everything filled in except which repo the key opens. */
export function newKeyLink(repo: string, device: string): string {
	const [owner = ''] = repo.split('/');
	return `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
		name: `BudgetTree ${device}`.trim().slice(0, 40),
		description: text.connect.keyDescription,
		target_name: owner,
		expires_in: '365',
		contents: 'write',
	})}`;
}

/** Says what is wrong with a pasted key, or returns null when it looks right. */
export function keyMistake(key: string): string | null {
	if (key.startsWith('github_pat_')) return null;
	if (/^gh[a-z]_/.test(key)) return text.connect.opensEverything;
	return text.connect.notAKey;
}

/** True in Safari on an iPhone or iPad, and false in an app opened from its home screen. */
export function isInIphoneBrowser(browser: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & { standalone?: boolean }): boolean {
	return browser.standalone !== true && ['iPhone', 'iPad'].includes(guessDeviceName(browser));
}

/** True in DuckDuckGo's own browser, and false in another browser with its extension. */
export function isInDuckDuckGo({ duckduckgo }: { userAgent: string; duckduckgo?: { platform?: string } }): boolean {
	return ['android', 'ios', 'macos', 'windows'].includes(duckduckgo?.platform ?? '');
}

/** A first guess at what to call this device. */
export function guessDeviceName({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): string {
	if (/iPhone/.test(userAgent)) return 'iPhone';
	// An iPad's browser says it is a Mac, but Macs have no touch screen.
	if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'iPad';
	if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? text.devices.androidPhone : text.devices.androidTablet;
	if (/Macintosh/.test(userAgent)) return 'Mac';
	if (/Windows/.test(userAgent)) return text.devices.windows;
	return text.devices.other;
}
