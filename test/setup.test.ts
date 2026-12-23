import { expect, test } from 'vitest';
import { deviceField, guessDeviceName, isInIphoneBrowser, keyMistake, newKeyLink, repoFromAddress } from '../src/setup.ts';

test.each([
	['https://github.com/sam/budgettree-data', 'sam/budgettree-data'],
	['  github.com/sam/budgettree-data/  ', 'sam/budgettree-data'],
	['https://www.github.com/sam/my.budget.git', 'sam/my.budget'],
	['https://github.com/sam/budgettree-data/tree/main/months?tab=files#top', 'sam/budgettree-data'],
	['sam/budgettree-data', 'sam/budgettree-data'],
	['https://github.com/sam', null],
	['https://gitlab.com/sam/budgettree-data', null],
	['my budget', null],
	['', null],
])('the address %j is the repo %j', (address, repo) => {
	expect(repoFromAddress(address)).toBe(repo);
});

test('the new-key link asks for one permission, for a year, from the right owner', () => {
	const link = new URL(newKeyLink('sam/budgettree-data', "Sam's phone"));
	expect(link.origin + link.pathname).toBe('https://github.com/settings/personal-access-tokens/new');
	expect(Object.fromEntries(link.searchParams)).toEqual({
		name: "BudgetTree Sam's phone",
		description: 'Lets BudgetTree on this device read and save your budget.',
		target_name: 'sam',
		expires_in: '365',
		contents: 'write',
	});
});

test('only a key that can be limited to one repo is accepted', () => {
	expect(keyMistake('github_pat_abc')).toBeNull();
	expect(keyMistake('ghp_abc')).toMatch(/every repo you have/);
	expect(keyMistake('hunter2')).toMatch(/github_pat_/);
});

test('only Safari on an iPhone or iPad needs the home screen advice', () => {
	const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', maxTouchPoints: 5 };
	expect(isInIphoneBrowser({ ...iphone, standalone: false })).toBe(true);
	expect(isInIphoneBrowser({ ...iphone, standalone: true })).toBe(false);
	expect(isInIphoneBrowser({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 10 })).toBe(false);
});

test.each([
	['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5, 'iPhone'],
	['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'iPad'],
	['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, 'Mac'],
	['Mozilla/5.0 (Linux; Android 16; Pixel 10) Mobile Safari/537.36', 5, 'Android phone'],
	['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, 'Windows computer'],
])('%s with %i touch points is called %s', (userAgent, maxTouchPoints, name) => {
	expect(guessDeviceName({ userAgent, maxTouchPoints })).toBe(name);
});

test.each([
	['Mozilla/5.0 (Linux; Android 16; Pixel 10) Mobile Safari/537.36', 5, 'device-handheld', 'What to call this device'],
	['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5, 'device-handheld', 'What to call this device'],
	['Mozilla/5.0 (Linux; Android 16; Pixel Tablet) Safari/537.36', 5, 'device-tablet', 'What to call this tablet'],
	['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'device-tablet', 'What to call this tablet'],
	['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, 'device-computer', 'What to call this computer'],
	['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, 'device-computer', 'What to call this computer'],
])('%s with %i touch points saves its name as %s', (userAgent, maxTouchPoints, id, label) => {
	expect(deviceField({ userAgent, maxTouchPoints })).toEqual({ id, label });
});
