export const NEW_REPO_LINK = 'https://github.com/new?name=budgettree-data&visibility=private';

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
		description: 'Lets BudgetTree on this device read and save your budget.',
		target_name: owner,
		expires_in: '365',
		contents: 'write',
	})}`;
}

/** Says what is wrong with a pasted key, or returns null when it looks right. */
export function keyMistake(key: string): string | null {
	if (key.startsWith('github_pat_')) return null;
	if (/^gh[a-z]_/.test(key)) return 'That kind of key opens every repo you have. Use the link above to make one that opens only your budget.';
	return "That doesn't look like a GitHub key. It should start with github_pat_";
}

/** True in Safari on an iPhone or iPad, and false in an app opened from its home screen. */
export function isInIphoneBrowser(browser: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & { standalone?: boolean }): boolean {
	return browser.standalone !== true && ['iPhone', 'iPad'].includes(guessDeviceName(browser));
}

/** A first guess at what to call this device. */
export function guessDeviceName({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): string {
	if (/iPhone/.test(userAgent)) return 'iPhone';
	// An iPad's browser says it is a Mac, but Macs have no touch screen.
	if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'iPad';
	if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? 'Android phone' : 'Android tablet';
	if (/Macintosh/.test(userAgent)) return 'Mac';
	if (/Windows/.test(userAgent)) return 'Windows computer';
	return 'Computer';
}
