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

async function plan(page: Page, name: string, amount: string) {
	const field = page.getByLabel(`Planned for ${name}`, { exact: true });
	await field.fill(amount);
	await field.press('Enter');
}

const row = (page: Page, name: string) => page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: false }) });
const leftToBudget = (page: Page, amount: string) => page.locator('.left-to-budget strong').filter({ hasText: new RegExp(`^${amount.replace(/[$.]/g, '\\$&')}$`) }).waitFor();

const heightOf = (page: Page, selector: string) => page.locator(selector).evaluate((element) => element.getBoundingClientRect().height);
const focused = (page: Page) => page.evaluate(() => document.activeElement?.tagName);

try {
	const phone = await openDevice();
	await leftToBudget(phone, '$0');
	assert.match(await row(phone, 'Groceries').innerText(), /\$188$/);
	assert.match(await row(phone, 'Eating out').innerText(), /-\$13$/);
	assert.match(await row(phone, 'Christmas').innerText(), /carries over[\s\S]*\$360$/);
	assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no sideways scrolling');
	console.log('ok: the sample shows a month that adds up');

	await phone.getByRole('button', { name: 'Next month' }).click();
	await phone.getByRole('button', { name: /^Start / }).click();
	await leftToBudget(phone, '$0');
	assert.match(await row(phone, 'Christmas').innerText(), /\$460$/);
	const steady = await heightOf(phone, '.top');
	await plan(phone, 'Paychecks', '3,600');
	await leftToBudget(phone, '$200');
	await phone.getByText('Give these dollars a job.').waitFor();
	await plan(phone, 'Groceries', '650.50');
	await leftToBudget(phone, '$149.50');
	await phone.getByRole('region', { name: 'Food' }).getByRole('button', { name: 'Add category' }).click();
	assert.equal(await focused(phone), 'INPUT');
	await phone.getByLabel('Name', { exact: true }).fill('Coffee');
	await phone.getByRole('button', { name: 'Add', exact: true }).click();
	await plan(phone, 'Coffee', '200');
	await leftToBudget(phone, '-$50.50');
	await phone.getByText('Over your income.').waitFor();
	assert.equal(await heightOf(phone, '.top'), steady, 'the page stays put while someone types');
	await plan(phone, 'Coffee', '149.5');
	await leftToBudget(phone, '$0');
	await phone.getByText('Every dollar has a job.').waitFor();
	console.log('ok: a visitor plans next month and reaches $0');

	await plan(phone, 'Coffee', '12x');
	assert.equal(await phone.getByLabel('Planned for Coffee').getAttribute('aria-invalid'), 'true');
	await phone.getByLabel('Planned for Coffee').press('Escape');
	assert.equal(await phone.getByLabel('Planned for Coffee').inputValue(), '$149.50');

	await row(phone, 'Coffee').getByRole('button').click();
	assert.equal(await focused(phone), 'H2', "opening a category doesn't open the keyboard");
	await phone.getByLabel('Group').selectOption({ label: 'Saving up' });
	await phone.getByLabel(/Carry the balance/).check();
	await phone.getByLabel(/Already saved before/).fill('20');
	await phone.getByRole('button', { name: 'Save' }).click();
	assert.match(await phone.getByRole('region', { name: 'Saving up' }).innerText(), /Coffee\s+carries over\s+\$169\.50/);
	await row(phone, 'Coffee').getByRole('button').click();
	await phone.getByRole('button', { name: 'Archive' }).click();
	await row(phone, 'Coffee').getByText('archived').waitFor();
	console.log('ok: a category can be moved, carried over, and archived');

	await phone.reload();
	await phone.getByRole('button', { name: 'Next month' }).click();
	await row(phone, 'Coffee').getByText('archived').waitFor();
	await phone.getByRole('button', { name: 'Reset the sample' }).click();
	await phone.getByRole('button', { name: 'Next month' }).click();
	await phone.getByRole('button', { name: /^Start / }).waitFor();
	assert.equal(calls, 0);
	console.log('ok: the sample keeps changes, resets, and never contacts GitHub');

	await phone.getByRole('link', { name: 'Start your own budget' }).click();
	await phone.getByLabel('Your key').waitFor();
	await phone.goBack();
	await phone.getByText('This is a sample budget.').waitFor();
	console.log('ok: Back returns to the sample');

	const laptop = await openDevice();
	for (const page of [phone, laptop]) {
		await page.getByRole('link', { name: 'Start your own budget' }).click();
		await page.getByLabel("Your repo's address").fill(`https://github.com/${github.repo}`);
		await page.getByLabel('Your key').fill('github_pat_test');
		await page.getByRole('button', { name: 'Connect' }).click();
		await page.getByText('Start with the income you expect.').waitFor();
	}
	await plan(laptop, 'Paychecks', '1000');
	await laptop.getByText('Saved to GitHub').waitFor();
	await plan(phone, 'Groceries', '400');
	await plan(phone, 'Gas', '100');
	await leftToBudget(phone, '$500');
	await phone.getByText('Saved to GitHub').waitFor();
	await laptop.reload();
	await leftToBudget(laptop, '$500');
	console.log('ok: two connected devices plan the same month and keep both changes');

	assert.deepEqual(crashes, []);
} finally {
	await browser.close();
	await server.close();
}
