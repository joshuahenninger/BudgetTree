// Drives the built app in Chrome against the in-memory GitHub. Run `npm run build` first.
import assert from 'node:assert/strict';
import { type Page, chromium } from 'playwright-core';
import { preview } from 'vite';
import { FakeGitHub } from './fakeGitHub.ts';

const server = await preview({ preview: { port: 0 } });
const app = server.resolvedUrls?.local[0];
assert.ok(app);
const browser = await chromium.launch({ channel: 'chrome' });

const github = new FakeGitHub();
let calls = 0;
const crashes: string[] = [];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function openDevice(): Promise<Page> {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
	context.setDefaultTimeout(10_000);
	const page = await context.newPage();
	page.on('pageerror', (error) => crashes.push(error.message));
	await page.route('https://api.github.com/**', async (route) => {
		calls++;
		const request = route.request();
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		const body = request.postData();
		const response = await github.fetch(request.url(), { method: request.method(), ...(body ? { body } : {}) });
		return route.fulfill({ status: response.status, headers: cors, body: await response.text() });
	});
	await page.goto(app!);
	await page.getByText('This is a sample budget.').waitFor();
	return page;
}

async function connect(page: Page) {
	await page.getByRole('link', { name: 'Start your own budget' }).click();
	await page.getByLabel("Your repo's address").fill(`https://github.com/${github.repo}`);
	await page.getByLabel('Your key').fill('github_pat_test');
	await page.getByRole('button', { name: 'Connect' }).click();
	await page.getByText('Saved to GitHub').waitFor();
}

async function rename(page: Page, from: string, to: string) {
	await page.getByLabel(`Name of ${from}`).fill(to);
	await page.getByLabel(`Name of ${from}`).press('Enter');
}

try {
	const phone = await openDevice();
	await rename(phone, 'Rent', 'Mortgage');
	await phone.reload();
	await phone.getByLabel('Name of Mortgage').waitFor();
	await phone.getByRole('button', { name: 'Reset the sample' }).click();
	await phone.getByLabel('Name of Rent').waitFor();
	assert.equal(calls, 0);
	console.log('ok: the sample opens first, keeps changes, resets, and never contacts GitHub');

	await phone.getByRole('link', { name: 'Start your own budget' }).click();
	await phone.getByLabel('Your key').waitFor();
	await phone.goBack();
	await phone.getByText('This is a sample budget.').waitFor();
	console.log('ok: Back returns to the sample');

	await connect(phone);
	const laptop = await openDevice();
	await connect(laptop);
	await rename(laptop, 'Gas', 'Fuel');
	await laptop.getByLabel('Name of Fuel').waitFor();
	await laptop.getByText('Saved to GitHub').waitFor();
	assert.match(github.files['budget.json'] ?? '', /"Fuel"/);
	console.log('ok: a connected device saves to GitHub');

	await rename(phone, 'Clothing', 'Clothes');
	await phone.getByRole('alert').getByText('changed on another device').waitFor();
	await phone.getByLabel('Name of Fuel').waitFor();
	console.log("ok: a second device sees the first one's change and doesn't overwrite it");

	assert.deepEqual(crashes, []);
} finally {
	await browser.close();
	await server.close();
}
