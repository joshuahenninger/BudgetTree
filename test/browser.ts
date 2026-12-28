// Drives the built app in Chrome against the in-memory GitHub. Run `npm run build` first.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type BrowserContext, type Locator, type Page, chromium } from 'playwright-core';
import { preview } from 'vite';
import { FakeGitHub } from './fakeGitHub.ts';

// A copy, because one check publishes a new version over it.
const site = mkdtempSync(join(tmpdir(), 'budgettree-site-'));
cpSync('dist', site, { recursive: true });
const server = await preview({ build: { outDir: site }, preview: { port: 0 } });
const app = server.resolvedUrls?.local[0];
assert.ok(app);
const browser = await chromium.launch({ channel: 'chrome' });

const github = new FakeGitHub();
let calls = 0;
const crashes: string[] = [];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

const noSignal = new Set<BrowserContext>();
/** Waits before each save reaches GitHub, when set. */
let holdSave: Promise<void> | null = null;

async function openDevice(locale = 'en-US', repo = github): Promise<Page> {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale });
	context.setDefaultTimeout(15_000);
	await context.route('https://api.github.com/**', async (route) => {
		calls++;
		if (noSignal.has(context)) return route.abort('internetdisconnected');
		const request = route.request();
		if (request.method() === 'PATCH') await holdSave;
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		const body = request.postData();
		const response = await repo.fetch(request.url(), { method: request.method(), ...(body ? { body } : {}) });
		return route.fulfill({ status: response.status, headers: cors, body: await response.text() });
	});
	const page = await openTab(context);
	await page.locator('.plan').waitFor();
	return page;
}

async function connect(page: Page, repo = github) {
	await page.getByRole('link', { name: 'Start your own budget' }).click();
	await page.getByLabel("Your repo's address").fill(`https://github.com/${repo.repo}`);
	await page.getByLabel('Your key').fill('github_pat_test');
	await page.getByRole('button', { name: 'Connect' }).click();
	await page.getByText('Start with the income you expect.').waitFor();
}

/** The fields that a password manager fills in. */
const savedLogin = (page: Page) => ({ name: page.locator('form [autocomplete=username]'), key: page.locator('form [autocomplete=current-password]') });

async function openTab(context: BrowserContext): Promise<Page> {
	const page = await context.newPage();
	page.on('pageerror', (error) => crashes.push(error.message));
	page.on('console', (message) => message.text().includes('Content Security Policy') && crashes.push(message.text()));
	await page.goto(app!);
	return page;
}

async function plan(page: Page, name: string, amount: string) {
	const field = page.getByLabel(`Planned for ${name}`, { exact: true });
	await field.fill(amount);
	await field.press('Enter');
}

const row = (page: Page, name: string) => page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: false }) });
/** Opens the details of a category or income source from the budget. */
async function editLine(page: Page, name: string) {
	await row(page, name).getByRole('button').click();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
}

const backToBudget = (page: Page) => page.getByRole('link', { name: 'Budget', exact: true }).click();
const leftToBudget = (page: Page, amount: string) => page.locator('.left-to-budget strong').filter({ hasText: new RegExp(`^${amount.replace(/[$.]/g, '\\$&')}$`) }).waitFor();

const transaction = (page: Page, index: number) => page.locator('.transactions li button').nth(index);

async function addTransaction(page: Page, amount: string, payee: string) {
	await page.getByRole('button', { name: 'Add transaction' }).click();
	assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'amount', 'the keypad is open for the amount');
	await page.keyboard.type(amount);
	await page.getByRole('button', { name: payee, exact: true }).click();
	await page.getByRole('button', { name: 'Save' }).click();
}

const categoryField = (page: Page) => page.getByRole('button', { name: /^Category: / });
const shownIn = async (field: Locator) => (await field.innerText()).replace(/\s+/g, ' ');

/** Opens a category field and picks the choice with this name. */
async function pick(field: Locator, name: string) {
	await field.click();
	const choices = field.page().getByRole('dialog', { name: 'Choose a category' }).locator('li button');
	await choices.filter({ has: field.page().getByText(name, { exact: true }) }).or(choices.getByText(name, { exact: true })).first().click();
}

async function buy(page: Page, amount: string, payee: string) {
	await page.getByRole('button', { name: 'Add transaction' }).click();
	await page.getByLabel('Amount').fill(amount);
	await page.getByLabel('Payee', { exact: true }).fill(payee);
	await categoryField(page).click();
	// After New category and Unknown.
	await page.getByRole('dialog', { name: 'Choose a category' }).locator('li button').nth(2).click();
	await page.getByRole('button', { name: 'Save' }).click();
}

async function waitUntil(done: () => boolean) {
	for (let tries = 0; !done(); tries++) {
		assert.ok(tries < 300, 'gave up waiting');
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
}

const heightOf = (page: Page, selector: string) => page.locator(selector).evaluate((element) => element.getBoundingClientRect().height);
const focused = (page: Page) => page.evaluate(() => document.activeElement?.tagName);

try {
	const phone = await openDevice();
	await leftToBudget(phone, '$0.00');
	assert.match(await row(phone, 'Groceries').innerText(), /\$188\.00$/);
	assert.match(await row(phone, 'Eating out').innerText(), /-\$13\.00$/);
	assert.match(await row(phone, 'Christmas').innerText(), /\$900\.00 carried in\s+\$360\.00$/);
	assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no sideways scrolling');
	console.log('ok: the sample shows a month that adds up');

	const plannedFor = (name: string) => phone.getByLabel(`Planned for ${name}`, { exact: true });
	const offers = phone.getByRole('button', { name: /^Match / });
	await plannedFor('Rent').click();
	assert.equal(await offers.count(), 0, 'a plan that matches what was spent has nothing to offer');
	await plannedFor('Car repairs').click();
	assert.equal(await offers.count(), 0, 'nothing was spent, so there is nothing to match');
	await plannedFor('Eating out').click();
	assert.deepEqual(await offers.allInnerTexts(), ['Match $163.00 spent']);
	const [offerBox, fieldBox, barBox] = [await offers.boundingBox(), await plannedFor('Eating out').boundingBox(), await phone.locator('.top').boundingBox()];
	assert.ok(offerBox!.x >= 0 && offerBox!.y >= barBox!.y + barBox!.height && offerBox!.y + offerBox!.height <= fieldBox!.y, 'the button is in view and off the field');
	await phone.keyboard.type('1');
	assert.equal(await offers.count(), 0, 'typing an amount puts the button away');
	await phone.keyboard.press('Escape');
	await offers.click();
	await phone.getByText('Eating out: $163.00 planned').waitFor();
	assert.equal(await focused(phone), 'BODY', "the phone's keyboard closes, so Undo is in view");
	assert.match(await row(phone, 'Eating out').innerText(), /\s\$0\.00$/);
	assert.equal(await plannedFor('Eating out').inputValue(), '$163.00');
	await leftToBudget(phone, '-$13.00');
	await phone.getByRole('button', { name: 'Undo' }).click();
	await phone.getByText('Eating out: $150.00 planned').waitFor();
	assert.match(await row(phone, 'Eating out').innerText(), /-\$13\.00$/);
	await leftToBudget(phone, '$0.00');
	await plannedFor('Groceries').focus();
	await phone.keyboard.press('Tab');
	await phone.keyboard.press('Enter');
	assert.equal(await phone.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Planned for Groceries', 'the keyboard keeps its place');
	assert.equal(await plannedFor('Groceries').inputValue(), '$436.00');
	await leftToBudget(phone, '$164.00');
	await phone.getByRole('button', { name: 'Undo' }).click();
	await leftToBudget(phone, '$0.00');
	console.log('ok: one tap plans what was spent, more or less than before, and it can be undone');

	const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', hasTouch: true, isMobile: true });
	touch.setDefaultTimeout(15_000);
	const touchPage = await openTab(touch);
	const eatingOut = touchPage.getByLabel('Planned for Eating out', { exact: true });
	await eatingOut.tap();
	// Android opens its copy and paste menu over the button when any text is selected.
	assert.deepEqual(await eatingOut.evaluate((field: HTMLInputElement) => [document.activeElement === field, field.value, field.placeholder]), [true, '', '$150.00'], 'a tap leaves no text to select');
	await touchPage.getByLabel('Planned for Car repairs').tap();
	assert.equal(await eatingOut.inputValue(), '$150.00', 'an amount stays when nothing was typed');
	await eatingOut.tap();
	await touchPage.keyboard.type('9');
	await touchPage.keyboard.press('Backspace');
	assert.equal(await eatingOut.getAttribute('placeholder'), '$0.00', 'clearing what was typed plans nothing, and the field says so');
	await touchPage.keyboard.type('170');
	await touchPage.keyboard.press('Enter');
	assert.equal(await eatingOut.inputValue(), '$170.00');
	await leftToBudget(touchPage, '-$20.00');
	await eatingOut.tap();
	await touchPage.getByRole('button', { name: 'Match $163.00 spent' }).tap();
	await touchPage.getByText('Eating out: $163.00 planned').waitFor();
	assert.equal(await eatingOut.inputValue(), '$163.00');
	await touch.close();
	console.log('ok: on a phone, a tap leaves no text selected, and typing replaces the amount');

	await phone.getByRole('button', { name: 'Next month' }).click();
	await phone.getByRole('button', { name: /^Start / }).click();
	await leftToBudget(phone, '$0.00');
	assert.match(await row(phone, 'Christmas').innerText(), /\$460\.00$/);
	assert.match(await row(phone, 'Groceries').innerText(), /\$188\.00 carried in\s+\$788\.00$/);
	assert.match(await row(phone, 'Eating out').innerText(), /-\$13\.00 carried in\s+\$137\.00$/);
	const steady = await heightOf(phone, '.top');
	await plan(phone, 'Paycheck 1', '1,900');
	await leftToBudget(phone, '$200.00');
	await phone.getByText('Give this money a job.').waitFor();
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
	await leftToBudget(phone, '$0.00');
	await phone.getByText('All your money has a job.').waitFor();
	console.log('ok: a visitor plans next month and reaches $0');

	await plan(phone, 'Coffee', '12x');
	assert.equal(await phone.getByLabel('Planned for Coffee').getAttribute('aria-invalid'), 'true');
	await phone.getByLabel('Planned for Coffee').press('Escape');
	assert.equal(await phone.getByLabel('Planned for Coffee').inputValue(), '$149.50');

	await editLine(phone, 'Coffee');
	assert.equal(await focused(phone), 'H2', "opening a category's details doesn't open the keyboard");
	await phone.getByLabel('Group').selectOption({ label: 'Saving up' });
	await phone.getByLabel(/Already saved before/).fill('20');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByRole('heading', { name: 'Coffee $169.50 left' }).waitFor();
	await backToBudget(phone);
	assert.match(await phone.getByRole('region', { name: 'Saving up' }).innerText(), /Coffee\s+\$20\.00 carried in\s+\$169\.50/);
	await editLine(phone, 'Coffee');
	await phone.getByRole('button', { name: 'Archive' }).click();
	await backToBudget(phone);
	await row(phone, 'Coffee').getByText('archived').waitFor();
	console.log('ok: a category can be moved, given an amount already saved, and archived');

	const moveBack = phone.getByLabel(/^Move back to your budget in /);
	await editLine(phone, 'Christmas');
	await moveBack.fill('360.01');
	await phone.getByRole('button', { name: 'Save' }).click();
	assert.equal(await moveBack.evaluate((field) => field === document.activeElement && field.getAttribute('aria-invalid')), 'true', "more than was carried in isn't saved");
	await moveBack.fill('360');
	await phone.getByRole('button', { name: 'Save' }).click();
	await backToBudget(phone);
	await leftToBudget(phone, '$360.00');
	assert.match(await row(phone, 'Christmas').innerText(), /\$360\.00 moved back\s+\$100\.00$/);
	await editLine(phone, 'Christmas');
	await moveBack.fill('0');
	await phone.getByRole('button', { name: 'Save' }).click();
	await backToBudget(phone);
	await leftToBudget(phone, '$0.00');
	assert.match(await row(phone, 'Christmas').innerText(), /\$360\.00 carried in\s+\$460\.00$/);
	await editLine(phone, 'Rent');
	assert.equal(await moveBack.count(), 0, 'a category that carried in nothing has nothing to move back');
	await phone.keyboard.press('Escape');
	await backToBudget(phone);
	console.log('ok: money that carried over moves back to the budget, and can be put back');

	const namesIn = (name: string) => phone.getByRole('region', { name }).locator('tbody th button').evaluateAll((buttons) => buttons.map((button) => button.firstChild?.textContent));
	await editLine(phone, 'Christmas');
	await phone.getByRole('button', { name: 'Move up or down' }).click();
	await phone.getByText('1 of 3').waitFor();
	const down = phone.getByRole('button', { name: 'Down', exact: true });
	const spot = await down.boundingBox();
	await down.click();
	await down.click();
	await phone.getByText('3 of 3').waitFor();
	assert.deepEqual(await namesIn('Saving up'), ['Car repairs', 'Coffee', 'Christmas']);
	assert.deepEqual(await down.boundingBox(), spot, 'the button stays under the thumb');
	await phone.keyboard.press('Enter');
	await phone.keyboard.press('Shift+Tab');
	assert.equal(await phone.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Up', 'the keyboard keeps its place at the end of the list');
	assert.deepEqual(await namesIn('Saving up'), ['Car repairs', 'Coffee', 'Christmas']);
	await row(phone, 'Coffee').getByRole('button').click();
	await phone.getByRole('button', { name: 'Up', exact: true }).click();
	assert.deepEqual(await namesIn('Saving up'), ['Coffee', 'Car repairs', 'Christmas']);
	await phone.getByRole('button', { name: 'Giving', exact: true }).click();
	await down.click();
	const inView = await phone.getByRole('button', { name: 'Giving', exact: true }).evaluate((element) => {
		const { top, bottom } = element.getBoundingClientRect();
		return top >= document.querySelector('.top')!.getBoundingClientRect().bottom && bottom <= document.querySelector('.dock')!.getBoundingClientRect().top;
	});
	assert.equal(inView, true, 'the moved item is not behind a bar');
	await phone.getByRole('button', { name: 'Done' }).click();
	const groupNames = () => phone.locator('.plan > section').evaluateAll((sections) => sections.map((section) => section.getAttribute('aria-label')));
	assert.deepEqual(await groupNames(), ['Housing', 'Giving', 'Food', 'Saving up']);
	console.log('ok: categories and groups move up and down, and the buttons stay put');

	await phone.reload();
	assert.deepEqual(await groupNames(), ['Housing', 'Giving', 'Food', 'Saving up']);
	await phone.getByRole('button', { name: 'Next month' }).click();
	await row(phone, 'Coffee').getByText('archived').waitFor();
	await plan(phone, 'Paycheck 1', '1950');
	await leftToBudget(phone, '$50.00');
	await phone.getByRole('button', { name: 'Next month' }).click();
	await phone.getByRole('button', { name: /^Start / }).click();
	await leftToBudget(phone, '$249.50');
	await phone.getByText('Includes $50.00 from last month.').waitFor();
	console.log('ok: money with no job stays in left to budget the next month');

	await phone.getByRole('button', { name: 'Reset the sample' }).click();
	await phone.getByRole('button', { name: 'Next month' }).click();
	await phone.getByRole('button', { name: /^Start / }).waitFor();
	assert.equal(calls, 0);
	console.log('ok: the sample keeps changes, resets, and never contacts GitHub');

	const flow = phone.locator('a.flow');
	assert.equal(await flow.count(), 0, 'a month with no money in or out has no totals');
	await phone.getByRole('button', { name: /^Plan from what you spent in / }).click();
	await phone.getByRole('heading', { name: 'Where your money went' }).waitFor();
	const spending = phone.locator('.spending');
	const flat = async (each: Locator) => (await each.innerText()).replace(/\s+/g, ' ');
	assert.equal(await flat(spending.locator('.flow')), 'Received $3,400.00 Spent $3,527.00');
	await phone.getByText('$127.00 more went out than came in.').waitFor();
	const groups = spending.locator('.lines > li');
	assert.deepEqual((await groups.locator('summary').allInnerTexts()).map((each) => each.replace(/\s+/g, ' ')), [
		'Rent 1 purchase $1,650.00',
		'Christmas 1 purchase $640.00',
		'Tithe 2 purchases $520.00',
		'Groceries 2 purchases $436.00',
		'Eating out 2 purchases $163.00',
		'Utilities 1 purchase $118.00',
	]);
	await groups.nth(4).locator('summary').click();
	assert.deepEqual((await groups.nth(4).locator('li').allInnerTexts()).map((each) => each.replace(/\s+/g, ' ')), ['Pizza Night 1 purchase $94.00', 'Taco Stand 1 purchase $69.00']);
	assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no sideways scrolling');
	await groups.nth(4).getByRole('link', { name: 'See these transactions' }).click();
	await phone.getByRole('heading', { name: 'Eating out -$13.00 left' }).waitFor();
	await phone.goBack();
	console.log('ok: the spending screen shows where the money went, by category and payee');

	const startFresh = spending.getByRole('checkbox', { name: /^Start fresh in / });
	assert.equal(await startFresh.isChecked(), false, 'a budget with a plan carries over unless someone says otherwise');
	await startFresh.check();
	await spending.getByRole('button', { name: /^Plan / }).click();
	await phone.getByText(/ is planned from what you spent/).waitFor();
	await leftToBudget(phone, '-$277.00');
	assert.match(await flat(row(phone, 'Groceries')), /^Groceries \$436\.00$/, 'nothing carried in');
	assert.equal(await phone.getByLabel('Planned for Groceries', { exact: true }).inputValue(), '$436.00');
	assert.equal(await phone.getByLabel('Planned for Car repairs', { exact: true }).inputValue(), '$150.00');
	await phone.getByRole('button', { name: 'Undo' }).click();
	await leftToBudget(phone, '$0.00');
	assert.match(await flat(row(phone, 'Groceries')), /\$188\.00 carried in \$788\.00$/);
	console.log('ok: one tap plans the next month from what was spent, starts it fresh, and can be undone');

	await phone.getByRole('button', { name: 'Previous month' }).click();
	assert.equal(await flat(flow), 'Received $3,400.00 Spent $3,527.00 See where it went');
	await flow.click();
	await phone.getByRole('heading', { name: 'Where your money went' }).waitFor();
	await backToBudget(phone);
	await addTransaction(phone, '42.10', 'Corner Market');
	assert.match(await flat(flow), /Spent \$3,569\.10/, 'the totals follow each purchase');
	await phone.getByText('Groceries: $145.90 left').waitFor();
	assert.match(await row(phone, 'Groceries').innerText(), /\$145\.90$/);
	console.log('ok: a repeat purchase takes an amount and two taps');

	await phone.getByRole('link', { name: 'Transactions' }).click();
	assert.match(await transaction(phone, 0).innerText(), /Corner Market\s+Groceries · This device\s+\$42\.10/);
	await transaction(phone, 0).click();
	assert.equal(await focused(phone), 'H2', "opening a transaction doesn't open the keyboard");
	await phone.getByLabel('Amount').fill('50');
	await phone.getByLabel('Note (optional)').fill('Birthday cake');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Groceries: $138.00 left').waitFor();
	await transaction(phone, 0).click();
	await phone.getByRole('button', { name: 'Delete' }).click();
	await phone.getByText('Deleted Corner Market $50.00').waitFor();
	assert.doesNotMatch(await phone.locator('.transactions').innerText(), /Birthday cake/);
	await phone.getByRole('button', { name: 'Undo' }).click();
	assert.match(await transaction(phone, 0).innerText(), /Birthday cake[\s\S]*\$50\.00$/);
	console.log('ok: a transaction can be changed, deleted, and brought back');

	const entry = async (amount: string, payee: string) => {
		await phone.getByRole('button', { name: 'Add transaction' }).click();
		await phone.getByLabel('Amount').fill(amount);
		await phone.getByLabel('Payee', { exact: true }).fill(payee);
	};
	const category = categoryField(phone);
	await entry('30', 'Little Sprouts');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Choose a category, or Unknown.').waitFor();
	await category.press('Enter');
	const list = phone.getByRole('dialog', { name: 'Choose a category' });
	assert.deepEqual(await list.getByRole('heading', { level: 3 }).allInnerTexts(), ['Giving', 'Housing', 'Food', 'Saving up']);
	assert.deepEqual((await list.getByRole('region', { name: 'Food' }).getByRole('button').allInnerTexts()).map((each) => each.split('\n')[0]), ['Groceries', 'Eating out']);
	const focusedChoice = () => phone.evaluate(() => (document.activeElement as HTMLElement).innerText.split('\n')[0]);
	const visited: (string | undefined)[] = [await focusedChoice()];
	for (const key of ['ArrowDown', 'End', 'Home']) {
		await phone.keyboard.press(key);
		visited.push(await focusedChoice());
	}
	assert.deepEqual(visited, ['+ New category', 'Unknown', 'Car repairs', '+ New category']);
	const finder = list.getByLabel('Search categories');
	const offered = async () => (await list.locator('li button').allInnerTexts()).map((each) => each.split('\n')[0]);
	const finderSpot = await finder.boundingBox();
	await phone.keyboard.type('CÁR');
	assert.equal(await finder.inputValue(), 'CÁR', 'typing goes to the search box from the list');
	assert.deepEqual(await offered(), ['Car repairs']);
	assert.deepEqual(await finder.boundingBox(), finderSpot, 'the search box stays put while the list gets shorter');
	await finder.fill('zzz');
	await list.getByText('None of these match.').waitFor();
	assert.deepEqual(await offered(), ['+ New category']);
	await phone.keyboard.press('Enter');
	assert.equal(await list.count(), 1, 'Enter picks nothing when nothing matches');
	await finder.fill('eat');
	await phone.keyboard.press('Enter');
	await list.waitFor({ state: 'detached' });
	assert.match(await shownIn(category), /^Eating out/);
	await category.click();
	assert.equal(await finder.inputValue(), '', 'the list opens whole again');
	assert.equal(await focusedChoice(), 'Eating out');
	await phone.keyboard.press('Home');
	console.log('ok: a search narrows the category list, and Enter picks the first match');
	const tall = phone.viewportSize()!;
	await phone.setViewportSize({ width: 320, height: 480 });
	const bar = await list.getByRole('button', { name: 'Cancel' }).evaluateHandle((button) => button.parentElement!);
	assert.ok(await bar.evaluate((each) => each.contains(document.elementFromPoint(160, innerHeight - 2))), 'nothing shows below Cancel');
	for (let step = 0; step < 8; step++) {
		await phone.keyboard.press('ArrowDown');
		const isInView = await bar.evaluate((each) => document.activeElement!.getBoundingClientRect().bottom <= each.getBoundingClientRect().top);
		assert.ok(isInView, `${await focusedChoice()} is behind Cancel`);
	}
	await phone.setViewportSize(tall);
	await phone.keyboard.press('Escape');
	await list.waitFor({ state: 'detached' });
	assert.equal(await phone.getByLabel('Payee', { exact: true }).inputValue(), 'Little Sprouts', 'closing the list leaves the transaction open');
	console.log('ok: the category list shows its groups as headings, and works from a keyboard');

	await pick(category, '+ New category');
	await phone.getByRole('dialog', { name: 'New category' }).getByLabel('Name').fill('Child care');
	await phone.getByRole('button', { name: 'Add', exact: true }).click();
	await phone.getByRole('dialog', { name: 'New category' }).waitFor();
	await phone.getByLabel('Group').selectOption({ label: 'Housing' });
	await phone.getByRole('button', { name: 'Add', exact: true }).click();
	await phone.getByRole('dialog', { name: 'New category' }).waitFor({ state: 'detached' });
	assert.equal(await shownIn(category), 'Child care $0.00 left');
	assert.deepEqual([await phone.getByLabel('Amount').inputValue(), await phone.getByLabel('Payee', { exact: true }).inputValue()], ['30', 'Little Sprouts'], 'what was typed is still there');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Child care: -$30.00 left').waitFor();
	console.log('ok: a new category can be made while adding a transaction');

	await entry('12.50', 'Mystery Shop');
	await pick(category, 'Unknown');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('1 transaction needs a category').waitFor();
	await backToBudget(phone);
	await leftToBudget(phone, '$0.00');
	const unknown = phone.locator('a.unknown');
	assert.match(await unknown.innerText(), /Unknown\s+1 transaction needs a category\s+-\$12\.50/);
	await phone.getByRole('button', { name: 'Next month' }).click();
	await unknown.click();
	assert.equal(await phone.getByRole('button', { name: 'Edit', exact: true }).count(), 0, 'Unknown has nothing to edit, archive, or delete');
	await transaction(phone, 0).click();
	assert.equal(await shownIn(category), 'Unknown');
	await pick(category, 'Eating out');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Every transaction has a category.').waitFor();
	await backToBudget(phone);
	assert.equal(await unknown.count(), 0);
	await phone.getByRole('button', { name: 'Previous month' }).click();
	await phone.getByRole('link', { name: 'Transactions' }).click();
	console.log('ok: a transaction can wait in Unknown, which shows until it has a category, even a month later');

	const search = phone.getByLabel('Search this month');
	for (const [text, found] of [['birthday', 1], ['corner', 4], ['1,700', 2], ['1700', 2], ["alex's", 4], ['zzz', 0]] as const) {
		await search.fill(text);
		assert.equal(await phone.locator('.transactions li').count(), found, `searching for ${text}`);
	}
	await search.fill('');
	await backToBudget(phone);
	await phone.evaluate(() => scrollTo(0, 300));
	for (const back of [() => phone.goBack(), () => backToBudget(phone)]) {
		// A trial click does the scrolling that a real one would.
		await row(phone, 'Groceries').getByRole('button').click({ trial: true });
		const place = await phone.evaluate(() => scrollY);
		assert.ok(place > 0);
		await row(phone, 'Groceries').getByRole('button').click();
		await phone.getByRole('heading', { name: 'Groceries $138.00 left' }).waitFor();
		assert.equal(await phone.evaluate(() => scrollY), 0);
		await back();
		await phone.locator('.plan').waitFor();
		assert.equal(await phone.evaluate(() => scrollY), place, 'the budget is where it was left');
	}
	await row(phone, 'Groceries').getByRole('button').click();
	await phone.getByRole('heading', { name: 'Groceries $138.00 left' }).waitFor();
	assert.equal(await phone.locator('.transactions li').count(), 4);
	await phone.getByRole('button', { name: 'Add transaction' }).click();
	assert.equal(await shownIn(category), 'Groceries $138.00 left');
	await phone.getByRole('button', { name: 'Taco Stand', exact: true }).click();
	assert.equal(await shownIn(category), 'Groceries $138.00 left', "a payee's usual category doesn't replace the open one");
	await phone.keyboard.press('Escape');
	await phone.goBack();
	await row(phone, 'Paycheck 1').getByRole('button').click();
	await phone.getByRole('heading', { name: 'Paycheck 1 $1,700.00 received' }).waitFor();
	await phone.getByRole('button', { name: 'Add transaction' }).click();
	assert.equal(await shownIn(category), 'Paycheck 1 $1,700.00 received');
	await phone.keyboard.press('Escape');
	await phone.goBack();
	await leftToBudget(phone, '$0.00');
	console.log('ok: search narrows the list, a category opens its own, a new transaction starts in the open one, and the budget stays where it was');

	await phone.getByRole('button', { name: 'Add transaction' }).click();
	await phone.keyboard.press('Escape');
	await phone.getByRole('dialog').waitFor({ state: 'detached' });
	await phone.getByRole('button', { name: 'Add transaction' }).click();
	await phone.getByLabel('Amount').press('Enter');
	await phone.getByText('Enter an amount, such as $12.50').waitFor();
	await phone.getByLabel('Amount').fill('20');
	await phone.getByLabel('Amount').press('Enter');
	assert.equal(await phone.evaluate(() => document.activeElement?.getAttribute('name')), 'payee', 'Enter goes on to the payee');
	await phone.getByLabel('Payee', { exact: true }).fill('northside dental');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Choose a category, or Unknown.').waitFor();
	await phone.getByText('Received', { exact: true }).last().click();
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Paycheck 2: $1,720.00 received').waitFor();
	await leftToBudget(phone, '$20.00');
	assert.match(await row(phone, 'Paycheck 2').innerText(), /\$20\.00 extra\s+\$1,720\.00$/);
	console.log("ok: money can't be spent from an income source, and extra income is left to budget");

	await entry('75', 'Aunt May');
	await category.click();
	assert.equal(await list.getByRole('button', { name: '+ New income' }).count(), 0, 'money spent never goes to income');
	await phone.keyboard.press('Escape');
	await phone.getByText('Received', { exact: true }).last().click();
	await category.click();
	assert.deepEqual((await offered()).slice(0, 3), ['+ New income', '+ New category', 'Unknown']);
	await finder.fill('zzz');
	assert.deepEqual(await offered(), ['+ New income', '+ New category']);
	await list.getByRole('button', { name: '+ New income' }).click();
	const newIncome = phone.getByRole('dialog', { name: 'New income' });
	await newIncome.getByLabel('Name').fill('Birthday money');
	await newIncome.getByRole('button', { name: 'Add', exact: true }).click();
	await newIncome.waitFor({ state: 'detached' });
	assert.equal(await shownIn(category), 'Birthday money');
	assert.deepEqual([await phone.getByLabel('Amount').inputValue(), await phone.getByLabel('Payee', { exact: true }).inputValue()], ['75', 'Aunt May'], 'what was typed is still there');
	await phone.getByRole('button', { name: 'Save' }).click();
	await phone.getByText('Birthday money: $75.00 received').waitFor();
	await leftToBudget(phone, '$95.00');
	console.log('ok: a new income source can be made while adding a transaction, and its money is left to budget');

	await phone.getByRole('link', { name: 'Privacy' }).click();
	await phone.getByText('BudgetTree has no server').waitFor();
	await phone.goBack();
	await phone.getByRole('link', { name: 'Start your own budget' }).click();
	await phone.getByLabel('Your key').waitFor();
	await phone.goBack();
	await phone.getByText('This is a sample budget.').waitFor();
	console.log('ok: Back returns to the sample');

	const laptop = await openDevice();
	for (const page of [phone, laptop]) await connect(page);
	await plan(laptop, 'Paycheck 1', '1000');
	await laptop.getByText('Saved to GitHub').waitFor();
	await plan(phone, 'Groceries', '400');
	await plan(phone, 'Gas', '100');
	await leftToBudget(phone, '$500.00');
	await phone.getByText('Saved to GitHub').waitFor();
	await laptop.reload();
	await leftToBudget(laptop, '$500.00');
	console.log('ok: two connected devices plan the same month and keep both changes');

	const receive = async (amount: string, name: string, isPicked = false) => {
		await phone.getByRole('button', { name: 'Add transaction' }).click();
		await phone.getByLabel('Amount').fill(amount);
		await phone.getByText('Received', { exact: true }).last().click();
		await phone.getByLabel('Payee', { exact: true }).fill('Northside Dental');
		if (isPicked) await pick(category, name);
		assert.equal(await shownIn(category), `${name} expecting $1,000.00`);
		await phone.getByRole('button', { name: 'Save' }).click();
	};
	await plan(phone, 'Paycheck 2', '1000');
	await leftToBudget(phone, '$1,500.00');
	await receive('950', 'Paycheck 1', true);
	await leftToBudget(phone, '$1,450.00');
	assert.match(await row(phone, 'Paycheck 1').innerText(), /\$50\.00 short\s+\$950\.00$/);
	await receive('1020', 'Paycheck 2');
	await leftToBudget(phone, '$1,470.00');
	await phone.getByText('Saved to GitHub').waitFor();
	await phone.getByText('Saved to GitHub').waitFor();
	console.log('ok: a paycheck goes to the next one expected, and counts at its real amount right away');

	const savedCommits = github.commitCount;
	for (const [page, payee] of [[phone, 'Bakery'], [laptop, 'Farm Stand']] as const) {
		await page.getByRole('button', { name: 'Add transaction' }).click();
		await page.getByLabel('Amount').fill('10');
		await page.getByLabel('Payee', { exact: true }).fill(payee);
		await pick(categoryField(page), 'Groceries');
	}
	await Promise.all([phone, laptop].map((page) => page.getByRole('button', { name: 'Save' }).click()));
	await waitUntil(() => github.commitCount === savedCommits + 2);
	await laptop.reload();
	await laptop.getByRole('link', { name: 'Transactions' }).click();
	await transaction(laptop, 1).waitFor();
	assert.deepEqual((await laptop.locator('.transactions li').allInnerTexts()).map((text) => text.split('\n')[0]).filter((payee) => payee !== 'Northside Dental').sort(), ['Bakery', 'Farm Stand']);
	console.log('ok: two devices add a transaction at the same moment and keep both');

	const saved = (text: string) => Object.values(github.files).some((file) => file.includes(text));
	let release = () => {};
	holdSave = new Promise((resolve) => (release = resolve));
	await buy(laptop, '1', 'Before');
	await laptop.getByText('Saving…').waitFor();
	await buy(laptop, '2', 'During');
	release();
	holdSave = null;
	await laptop.getByText('Saved to GitHub').waitFor();
	assert.deepEqual([saved('Before'), saved('During')], [true, true]);
	console.log('ok: a purchase added during a backup is backed up too');

	await buy(laptop, '7', 'Put Away');
	const putAway = Date.now();
	await laptop.evaluate(() => {
		Object.defineProperty(document, 'hidden', { configurable: true, value: true });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await waitUntil(() => saved('Put Away'));
	assert.ok(Date.now() - putAway < 3_000, 'putting the phone away backs up without the five-second wait');
	console.log('ok: putting the page away backs it up at once');

	noSignal.add(phone.context());
	await buy(phone, '3', 'Basement Shop');
	await phone.getByText('Offline. Saved on this device').waitFor();
	await phone.close();
	const reopened = await openTab(phone.context());
	await reopened.getByRole('link', { name: 'Transactions' }).click();
	await reopened.getByRole('button', { name: 'Basement Shop' }).waitFor();
	assert.equal(saved('Basement Shop'), false);
	noSignal.delete(phone.context());
	await reopened.evaluate(() => dispatchEvent(new Event('online')));
	await reopened.getByText('Saved to GitHub').waitFor();
	assert.equal(saved('Basement Shop'), true);
	await reopened.getByRole('button', { name: 'During' }).waitFor();
	console.log('ok: a purchase added with no signal survives closing the page and is backed up later');

	const otherTab = await openTab(phone.context());
	await otherTab.getByRole('link', { name: 'Transactions' }).click();
	await buy(reopened, '4', 'First Tab');
	await buy(otherTab, '5', 'Second Tab');
	for (const tab of [reopened, otherTab]) for (const payee of ['First Tab', 'Second Tab']) await tab.getByRole('button', { name: payee }).waitFor();
	await waitUntil(() => saved('First Tab') && saved('Second Tab'));
	await otherTab.close();
	console.log('ok: two tabs show and keep the purchases from both');

	github.outage = () => new Response('{}', { status: 401 });
	await buy(reopened, '6', 'Expired Key');
	await reopened.getByText('safe on this device').waitFor();
	await reopened.getByRole('link', { name: 'Use a new key' }).click();
	github.outage = null;
	assert.equal(await savedLogin(reopened).name.inputValue(), `github.com/${github.repo}`, 'a password manager can tell which key is replaced');
	await reopened.getByLabel('Your key').fill('github_pat_old');
	await reopened.getByLabel('Device name').focus();
	await reopened.getByLabel('Your key').click();
	await reopened.keyboard.type('github_pat_new');
	assert.equal(await reopened.getByLabel('Your key').inputValue(), 'github_pat_new', 'a new key takes the place of one that was filled in');
	await reopened.getByRole('button', { name: 'Connect' }).click();
	await reopened.getByText('Saved to GitHub').waitFor();
	assert.equal(saved('Expired Key'), true);
	console.log('ok: a new key keeps the changes that were waiting for it');

	await reopened.getByRole('link', { name: 'Settings' }).click();
	await reopened.getByLabel('Device name').fill("Sam's phone");
	await reopened.getByRole('button', { name: 'Save' }).click();
	await reopened.getByRole('link', { name: 'Back to your budget' }).click();
	await buy(reopened, '8', 'Renamed');
	await reopened.getByRole('link', { name: 'Settings' }).click();
	await reopened.getByText('Saved to GitHub').waitFor();
	assert.match(Object.values(github.files).join(), /"payee": "Renamed",\s+"by": "Sam's phone"/);
	console.log("ok: settings rename the device, and a backup that is waiting still runs there");

	await reopened.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
	noSignal.add(reopened.context());
	await reopened.context().setOffline(true);
	await reopened.goto(app);
	await reopened.getByRole('link', { name: 'Transactions' }).click();
	await reopened.getByRole('button', { name: 'Renamed' }).waitFor();
	await buy(reopened, '9', 'No Signal');
	await reopened.getByText('Offline. Saved on this device').waitFor();
	noSignal.delete(reopened.context());
	await reopened.context().setOffline(false);
	await reopened.getByText('Saved to GitHub').waitFor();
	assert.equal(saved('No Signal'), true);
	console.log('ok: the app opens with no signal, and backs up when the signal returns');

	const [script = ''] = readdirSync(join(site, 'assets')).filter((name) => name.endsWith('.js'));
	writeFileSync(join(site, 'assets', 'index-new.js'), `${readFileSync(join(site, 'assets', script), 'utf8')};document.title = 'New version';`);
	rmSync(join(site, 'assets', script));
	writeFileSync(join(site, 'index.html'), readFileSync(join(site, 'index.html'), 'utf8').replace(script, 'index-new.js'));
	writeFileSync(join(site, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><title>New logo</title></svg>');
	for (const offline of [false, true]) {
		await reopened.context().setOffline(offline);
		await reopened.goto(app);
		await reopened.getByRole('link', { name: 'Settings' }).waitFor();
		assert.equal(await reopened.title(), 'New version');
		assert.match(await reopened.evaluate(async () => (await fetch('./icon.svg')).text()), /New logo/, 'a file that keeps its name is replaced too');
	}
	await reopened.context().setOffline(false);
	assert.equal(await reopened.evaluate(async (old) => (await (await caches.open('budgettree-page')).keys()).some(({ url }) => url.endsWith(old)), script), false);
	console.log('ok: a new version shows on the next visit, stays for offline use, and replaces the old one');

	await reopened.getByRole('link', { name: 'Settings' }).click();
	reopened.on('dialog', (dialog) => void dialog.accept());
	await reopened.getByRole('button', { name: 'Disconnect' }).click();
	await reopened.getByText('This is a sample budget.').waitFor();
	assert.deepEqual(await reopened.evaluate(() => Object.keys(localStorage)), []);
	console.log('ok: disconnecting brings back the sample and leaves nothing behind');

	const zurich = new FakeGitHub();
	const swiss = await openDevice('de-CH', zurich);
	const shown = async (name: string) => (await row(swiss, name).locator('td').last().innerText()).replace(/\s/g, ' ');
	assert.equal(await shown('Groceries'), 'CHF 188.00');
	await connect(swiss, zurich);
	await swiss.getByText('Amounts are in Swiss Franc (CHF).').waitFor();
	await swiss.getByRole('link', { name: 'Change' }).click();
	const currency = swiss.getByLabel("This budget's currency");
	await currency.waitFor();
	assert.equal(await currency.locator('option[value=JPY]').count(), 1);
	await currency.selectOption('EUR');
	await swiss.getByRole('link', { name: 'Back to your budget' }).click();
	await swiss.getByText('Amounts are in Euro (EUR).').waitFor();
	await plan(swiss, 'Paycheck 1', '1250,5');
	assert.match(await swiss.getByLabel('Planned for Paycheck 1').inputValue(), /^EUR\s1['’]250\.50$/);
	await swiss.getByText('Saved to GitHub').waitFor();
	assert.match(zurich.files['budget.json'] ?? '', /"currency": "EUR"/);
	assert.equal(Object.values(zurich.files).some((file) => /": 125050\b/.test(file)), true);
	await swiss.getByRole('link', { name: 'Settings' }).click();
	assert.deepEqual([await currency.inputValue(), await currency.locator('option[value=CHF]').count(), await currency.locator('option[value=JPY]').count()], ['EUR', 1, 0]);
	console.log("ok: a budget starts in the country's currency, and can change to one that fits its amounts");

	const bank = new FakeGitHub();
	const [desk, couch] = [await openDevice('en-US', bank), await openDevice('en-US', bank)];
	await connect(desk, bank);
	await plan(desk, 'Groceries', '400');
	await desk.getByRole('button', { name: 'Add transaction' }).click();
	await desk.getByLabel('Amount').fill('42.10');
	await desk.getByLabel('Payee', { exact: true }).fill('Corner Market');
	await pick(categoryField(desk), 'Groceries');
	await desk.getByRole('button', { name: 'Save' }).click();
	const day = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
	const lines = ['COFFEE BAR 88,,Sale,-5.00', 'COFFEE BAR 88,,Sale,-5.00', 'CORNER MARKET 0412,,Sale,-42.10', 'Payment Thank You,,Payment,350.00', 'TEA HOUSE,,Sale,-4.00'];
	const activity = ['Transaction Date,Post Date,Description,Category,Type,Amount,Memo', ...lines.map((line) => `${day},${day},${line},`)].join('\r\n');
	const importFile = async (page: Page, name: string, text = activity) => {
		await page.getByRole('link', { name: 'Transactions', exact: true }).click();
		await page.getByRole('link', { name: 'Import' }).click();
		await page.getByLabel('Choose a file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
	};
	await importFile(desk, 'activity.csv');
	await desk.getByRole('heading', { name: 'To review (3)' }).waitFor();
	await desk.getByText('You already entered these (1)').waitFor();
	await desk.getByText('Left out (1)').waitFor();
	const coffees = desk.getByLabel('Category: COFFEE BAR 88');
	const rest = desk.getByRole('button', { name: /^Set \d+ to Unknown$/ });
	assert.equal(await rest.innerText(), 'Set 3 to Unknown');
	await rest.click();
	assert.deepEqual(await desk.locator('.review').first().locator('.picker').allInnerTexts(), ['Unknown', 'Unknown', 'Unknown']);
	assert.equal(await rest.count(), 0);
	await desk.getByRole('button', { name: 'Add 3' }).waitFor();
	await desk.getByRole('button', { name: 'Cancel' }).click();
	await desk.getByLabel('Choose a file').setInputFiles({ name: 'activity.csv', mimeType: 'text/csv', buffer: Buffer.from(activity) });
	await desk.getByLabel('Payee: COFFEE BAR 88').first().fill('Coffee');
	await pick(coffees.first(), 'Eating out');
	assert.equal(await shownIn(coffees.last()), 'Eating out $0.00 left', 'the same shop is chosen once');
	await desk.getByRole('button', { name: 'Add a note: COFFEE BAR 88' }).first().click();
	assert.equal(await desk.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Note (optional): COFFEE BAR 88');
	await desk.keyboard.type('With Sam');
	await desk.getByText('Left out (1)').click();
	const payment = desk.getByLabel('Category: Payment Thank You');
	await pick(payment, '+ New income');
	await desk.getByRole('dialog', { name: 'New income' }).getByLabel('Name').fill('Cash back');
	await desk.getByRole('button', { name: 'Add', exact: true }).click();
	assert.equal(await shownIn(payment), 'Cash back');
	await pick(payment, 'Leave out');
	await coffees.first().click();
	assert.equal(await desk.getByRole('button', { name: '+ New income' }).count(), 0, 'a purchase never goes to income');
	await desk.keyboard.press('Escape');
	await desk.getByText('Name the account').waitFor();
	assert.equal(await desk.getByRole('button', { name: 'Add 2' }).isDisabled(), true);
	await desk.getByLabel('Name this account').fill('Checking');
	await desk.getByText('1 needs your choice').waitFor();
	await desk.getByRole('button', { name: 'Add 2' }).click();
	await desk.getByText('Added 2 transactions.').waitFor();
	await desk.getByRole('heading', { name: 'To review (1)' }).waitFor();
	const tea = desk.getByLabel('Category: TEA HOUSE');
	await pick(tea, '+ New category');
	await desk.getByLabel('Name', { exact: true }).fill('Tea');
	await desk.getByLabel('Group').selectOption({ label: 'Food' });
	await desk.getByRole('button', { name: 'Add', exact: true }).click();
	assert.equal(await shownIn(tea), 'Tea $0.00 left');
	await pick(tea, 'Unknown');
	await desk.getByRole('button', { name: 'Add 1' }).waitFor();
	await pick(tea, 'Leave out');
	assert.equal(await desk.getByRole('button', { name: 'Add a note: TEA HOUSE' }).count(), 0, 'a row that is left out has no note');
	await desk.getByRole('button', { name: 'Save' }).click();
	await desk.getByRole('link', { name: 'Back to your transactions' }).click();
	await transaction(desk, 2).waitFor();
	assert.deepEqual((await desk.locator('.transactions li').allInnerTexts()).map((each) => each.split('\n')[0]).sort(), ['Coffee', 'Coffee', 'Corner Market']);
	assert.equal(await desk.locator('.transactions li').filter({ hasText: 'With Sam' }).count(), 1, 'a note is for one purchase');
	await desk.getByText('Saved to GitHub').waitFor();
	const [account] = JSON.parse(bank.files['bank/accounts.json'] ?? '').accounts;
	assert.equal(account.name, 'Checking');
	const recorded = Object.entries(bank.files).find(([path]) => /^bank\/\d/.test(path))?.[1] ?? '';
	assert.deepEqual(JSON.parse(recorded).rows.map((each: { account: string }) => each.account), Array(5).fill(account.id));
	console.log('ok: a bank file adds what is new, matches what was entered, and keeps two purchases that look the same');

	const lost = new FakeGitHub();
	for (const [userAgent, name] of [
		['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Windows computer'],
		['Mozilla/5.0 (Linux; Android 16; Pixel 10) Mobile Safari/537.36', 'Android phone'],
	] as const) {
		const page = await openTab(await browser.newContext({ locale: 'en-US', userAgent }));
		await page.getByRole('link', { name: 'Start your own budget' }).click();
		const device = page.getByLabel('Device name');
		assert.deepEqual([await device.inputValue(), await device.getAttribute('autocomplete')], [name, 'off']);
		await page.context().close();
	}
	console.log('ok: a computer and a phone each start with their own device name');

	const wrong = await openDevice('en-US', lost);
	for (const [page, repo] of [[wrong, lost], [couch, bank]] as const) {
		await page.getByRole('link', { name: 'Start your own budget' }).click();
		await page.getByRole('link', { name: 'connect to it instead' }).click();
		await page.getByRole('heading', { name: 'Find your budget' }).waitFor();
		await page.goBack();
		await page.goBack();
		await page.getByRole('link', { name: 'Connect to a budget you already have' }).click();
		await page.getByText('If you saved your key in a password manager').waitFor();
		const { name, key } = savedLogin(page);
		await name.fill(`https://github.com/${repo.repo}`);
		await key.fill('github_pat_test');
		assert.equal(await name.inputValue(), `github.com/${repo.repo}`, 'the address is written one way, so a password manager keeps one entry for it');
		await page.getByRole('button', { name: 'Connect' }).click();
	}
	await wrong.getByText('There is no budget in').waitFor();
	assert.deepEqual(lost.files, {});
	console.log('ok: a budget that is already on GitHub opens from its own link, and a repo without one is left alone');
	await couch.getByRole('link', { name: 'Transactions', exact: true }).click();
	await transaction(couch, 0).click();
	await couch.getByRole('button', { name: 'Delete' }).click();
	const viewport = couch.viewportSize()!;
	await couch.setViewportSize({ width: 390, height: 844 });
	await importFile(couch, 'Chase1234_Activity20261014_20261221_20261222.CSV');
	await couch.getByText('3 were imported before. Nothing in it is new.').waitFor();
	assert.equal(await couch.locator('section').evaluateAll((cards) => cards.some((card) => card.scrollWidth > card.clientWidth)), false, "a long file name stays in its card");
	await couch.setViewportSize(viewport);
	const from = couch.getByLabel('Which account is this file from?');
	assert.equal(await from.locator('option:checked').innerText(), 'Checking');
	await from.selectOption({ label: 'A new account' });
	await couch.getByText('5 of these are already in Checking.').waitFor();
	await couch.getByLabel('Name this account').fill('checking ');
	await couch.getByText('You already have an account with this name.').waitFor();
	assert.equal(await couch.getByRole('button', { name: /^(Add \d|Save)/ }).isDisabled(), true);
	await from.selectOption({ label: 'Checking' });
	await couch.getByText('Nothing in it is new.').waitFor();
	const choose = (text: string) => couch.getByLabel('Choose another file').setInputFiles({ name: 'activity.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
	await choose(activity.replaceAll(day, '01/01/2020'));
	await from.locator('option:checked', { hasText: 'Choose an account' }).waitFor({ state: 'attached' });
	await choose('Date,Total');
	await couch.getByText("This isn't a CSV file of account activity from Chase or Capital One, or of orders from Amazon.").waitFor();
	await couch.getByLabel('Account name: Checking').fill('Joint checking');
	await couch.getByRole('button', { name: 'Save' }).click();
	await couch.getByLabel('Account name: Joint checking').waitFor();
	const capitalOne = ['Account Number,Transaction Description,Transaction Date,Transaction Type,Transaction Amount,Balance', `1234,Debit Card Purchase - BOOK NOOK,${day.replace(/20(\d\d)$/, '$1')},Debit,12.5,100.00`].join('\n');
	await couch.getByLabel('Choose a file').setInputFiles({ name: '360Checking.csv', mimeType: 'text/csv', buffer: Buffer.from(capitalOne) });
	await from.selectOption({ label: 'A new account' });
	await couch.getByRole('heading', { name: 'To review (1)' }).waitFor();
	assert.equal(await couch.getByLabel('Payee: Debit Card Purchase - BOOK NOOK').inputValue(), 'Book Nook');
	assert.equal(await couch.locator('.review .spent').innerText(), '$12.50');
	await couch.getByRole('button', { name: 'Cancel' }).click();
	console.log('ok: a Capital One file is read too');
	await couch.getByRole('link', { name: 'Back to your transactions' }).click();
	await transaction(couch, 1).waitFor();
	assert.equal(await couch.locator('.transactions li').count(), 2);
	await couch.getByText('Saved to GitHub').waitFor();
	assert.deepEqual(JSON.parse(bank.files['bank/accounts.json'] ?? '').accounts, [{ id: account.id, name: 'Joint checking' }]);
	console.log('ok: importing the file again on another device picks its account and adds nothing, and a deleted purchase stays deleted');
	console.log('ok: a file for the wrong account gets a warning, and an account can be renamed');

	const zelle = (amount: string) => `${day},${day},Zelle from Kent,,Return,${amount},`;
	const zelles = ['Transaction Date,Post Date,Description,Category,Type,Amount,Memo', ...['100.00', '35.00', '50.00'].map(zelle)].join('\n');
	await importFile(couch, 'kent.csv', zelles);
	await from.selectOption({ label: 'A new account' });
	const kentRow = (amount: string) => couch.locator('.review li').filter({ hasText: `+${amount}` }).getByRole('button', { name: /^Category: / });
	await pick(kentRow('$100.00'), 'Utilities');
	assert.match(await shownIn(kentRow('$35.00')), /^Utilities/, 'the same shop is chosen once');
	await pick(kentRow('$35.00'), 'Eating out');
	const asked = couch.getByRole('dialog', { name: 'Remember this for Zelle from Kent?' });
	assert.deepEqual((await asked.locator('li').allInnerTexts()).map((each) => each.replace(/\s+/g, ' ')), [
		'$100.00 is always Utilities Other amounts are Eating out',
		'$35.00 is always Eating out Other amounts are Utilities',
		'Both You choose a category for other amounts',
		"Don't save a rule",
	]);
	await asked.getByRole('button', { name: 'Cancel' }).click();
	assert.match(await shownIn(kentRow('$35.00')), /^Utilities/, 'Cancel changes nothing');
	await pick(kentRow('$35.00'), 'Eating out');
	await asked.getByRole('button', { name: '$100.00 is always Utilities' }).click();
	assert.match(await shownIn(kentRow('$50.00')), /^Eating out/);
	await couch.getByLabel('Name this account').fill('Zelle');
	await couch.getByRole('button', { name: 'Add 3' }).click();
	await couch.getByText('Added 3 transactions.').waitFor();
	await couch.getByRole('link', { name: 'Back to your transactions' }).click();
	console.log('ok: replacing a category in an import offers a rule for the exact amount');

	const enterFromKent = async (amount: string) => {
		await couch.getByRole('button', { name: 'Add transaction' }).click();
		await couch.getByLabel('Amount').fill(amount);
		await couch.getByText('Received', { exact: true }).last().click();
		await couch.getByLabel('Payee', { exact: true }).fill('zelle from kent');
	};
	await enterFromKent('100');
	assert.match(await shownIn(categoryField(couch)), /^Utilities/);
	await couch.getByLabel('Amount').fill('12');
	assert.match(await shownIn(categoryField(couch)), /^Eating out/);
	await couch.getByLabel('Amount').fill('100');
	await pick(categoryField(couch), 'Groceries');
	await couch.getByRole('button', { name: 'Save' }).click();
	const changing = couch.getByRole('dialog', { name: 'Change the rule for zelle from kent?' });
	await changing.getByText('Your rule says $100.00 is Utilities.').waitFor();
	await changing.getByRole('button', { name: '$100.00 is always Groceries' }).click();
	await changing.waitFor({ state: 'detached' });
	await couch.getByText('Saved to GitHub').waitFor();
	assert.deepEqual(JSON.parse(bank.files['rules.json'] ?? '').rules.map(({ amount }: { amount: number }) => amount), [10000]);
	await couch.getByRole('link', { name: 'Settings' }).click();
	await couch.getByText('+$100.00 is always Groceries').waitFor();
	console.log('ok: a rule fills in a new transaction, and can be changed from one');

	const listedRules = async () => (await couch.locator('.settings .options li').allInnerTexts()).map((each) => each.replace(/\s+/g, ' '));
	await couch.getByRole('button', { name: 'Add rule' }).click();
	const newRule = couch.getByRole('dialog', { name: 'New rule' });
	const editorCategory = newRule.getByRole('button', { name: /^Category: / });
	await newRule.getByLabel('Amount').fill('100');
	await newRule.getByRole('button', { name: 'Save' }).click();
	await newRule.getByText('Enter who you paid.').waitFor();
	await newRule.getByText('Received', { exact: true }).click();
	await newRule.getByRole('button', { name: 'zelle from kent' }).click();
	await newRule.getByRole('button', { name: 'Save' }).click();
	await newRule.getByRole('alert').getByText('Choose a category').waitFor();
	await editorCategory.click();
	assert.equal(await couch.getByRole('dialog', { name: 'Choose a category' }).getByRole('button', { name: 'Unknown' }).count(), 0, 'a rule needs a real category');
	await couch.keyboard.press('Escape');
	await pick(editorCategory, 'Eating out');
	await newRule.getByText('You already have a rule that $100.00 is Groceries. Saving replaces it.').waitFor();
	await newRule.getByLabel('Amount').fill('35');
	assert.equal(await newRule.getByText('Saving replaces it.').count(), 0);
	assert.equal(await newRule.getByRole('checkbox').count(), 0, 'the $35.00 is in Eating out already');
	await newRule.getByRole('button', { name: 'Save' }).click();
	await newRule.waitFor({ state: 'detached' });
	assert.deepEqual((await listedRules()).map((each) => each.toLowerCase()), ['zelle from kent +$35.00 is always eating out', 'zelle from kent +$100.00 is always groceries']);
	console.log('ok: a rule can be added in Settings, which warns before it replaces another');

	await couch.getByRole('button', { name: '+$100.00 is always Groceries' }).click();
	const editor = couch.getByRole('dialog', { name: 'zelle from kent' });
	assert.equal(await focused(couch), 'H2', "opening a rule doesn't open the keyboard");
	const moveToo = editor.getByRole('checkbox');
	assert.equal(await moveToo.isChecked(), false);
	assert.match(await editor.locator('.check').innerText(), /^Also move 1 matching transaction from this month to Groceries\s+\w+, .* · Utilities$/);
	await pick(editor.getByRole('button', { name: /^Category: / }), 'Eating out');
	assert.match(await editor.locator('.check').innerText(), /^Also move 2 matching transactions from this month to Eating out/);
	await moveToo.check();
	await editor.getByRole('button', { name: 'Save' }).click();
	await couch.getByText('Moved 2 transactions to Eating out.').waitFor();
	await couch.getByRole('button', { name: '+$100.00 is always Eating out' }).click();
	assert.equal(await moveToo.count(), 0, 'nothing is left to move');
	await editor.getByRole('button', { name: 'Delete' }).click();
	await editor.waitFor({ state: 'detached' });
	const savedAmounts = () => JSON.parse(bank.files['rules.json'] ?? '').rules.map(({ amount }: { amount: number }) => amount).join();
	await waitUntil(() => savedAmounts() === '3500');
	await couch.getByRole('link', { name: 'Back to your budget' }).click();
	await couch.getByRole('link', { name: 'Transactions', exact: true }).click();
	await transaction(couch, 0).waitFor();
	const fromKent = (await couch.locator('.transactions li').filter({ hasText: /zelle from kent/i }).allInnerTexts()).filter((each) => each.includes('$100.00'));
	assert.deepEqual(fromKent.map((each) => each.includes('Eating out')), [true, true]);
	await couch.getByRole('link', { name: 'Budget', exact: true }).click();
	await couch.getByRole('link', { name: 'Settings' }).click();
	console.log("ok: changing a rule in Settings can move this month's transactions too, and a rule can be deleted");

	const shipped = new Date().toISOString();
	const orders = ['Billing Address,Currency,Gift Message,Order ID,Order Status,Product Name,Ship Date,Total Amount', ...['"Castle Set, 900 Pieces",{},30.00', 'Dish Soap (Pack of 2),{},12.50', 'Phone Case,{},6.25'].map((each, index) => `"1 Main St, Springfield",USD,Happy birthday,111-${index === 2 ? 2 : 1},Closed,${each.replace('{}', shipped)}`)].join('\r\n');
	await couch.getByRole('link', { name: 'Back to your budget' }).click();
	await importFile(couch, 'Order History.csv', orders);
	await couch.getByText('Saved 3 items from Amazon. 3 have no matching charge yet').waitFor();
	const amazonCard = ['Transaction Date,Post Date,Description,Category,Type,Amount,Memo', `${day},${day},AMAZON MKTPL*2B3C4D5E6,Shopping,Sale,-42.50,`].join('\n');
	await couch.getByLabel('Choose another file').setInputFiles({ name: 'card.csv', mimeType: 'text/csv', buffer: Buffer.from(amazonCard) });
	await from.selectOption({ label: 'A new account' });
	await couch.getByText('This paid for Castle Set, Dish Soap.').waitFor();
	await couch.getByLabel('Name this account').fill('Card');
	await couch.getByRole('button', { name: 'Add 1' }).click();
	await couch.getByRole('heading', { name: 'Amazon charges to sort (1)' }).waitFor();
	const sortButton = couch.getByRole('button', { name: /^Sort/ });
	assert.equal(await sortButton.isDisabled(), true);
	await pick(couch.getByLabel('Category: Castle Set'), 'Eating out');
	assert.equal(await sortButton.isDisabled(), true, 'every item needs a category');
	await pick(couch.getByLabel('Category: Dish Soap'), 'Groceries');
	await sortButton.click();
	await couch.getByText('Sorted 1 charge.').waitFor();
	assert.equal(await couch.getByRole('heading', { name: 'Amazon charges to sort' }).count(), 0);
	await couch.getByRole('link', { name: 'Back to your transactions' }).click();
	const sortedParts = couch.locator('.transactions li').filter({ hasText: 'Amazon' });
	await sortedParts.nth(1).waitFor();
	const parts = (await sortedParts.allInnerTexts()).join(' ');
	for (const each of ['$30.00', 'Castle Set', '$12.50', 'Dish Soap']) assert.ok(parts.includes(each), each);
	for (const index of [0, 1]) {
		await sortedParts.nth(index).getByRole('button').click();
		assert.equal(await shownIn(couch.locator('.account')), 'Account Card', 'each part shows the account that was charged');
		await couch.keyboard.press('Escape');
	}
	await couch.locator('.transactions li').filter({ hasText: /zelle from kent/ }).getByRole('button').click();
	await couch.getByLabel('Amount').waitFor();
	assert.equal(await couch.locator('.account').count(), 0, 'one that was typed in has no account');
	await couch.keyboard.press('Escape');
	const savedOrders = () => Object.entries(bank.files).find(([path]) => path.startsWith('orders/'))?.[1] ?? '';
	await waitUntil(() => (savedOrders().match(/"transaction"/g) ?? []).length === 2);
	assert.doesNotMatch(savedOrders(), /Main St|birthday/, 'addresses and gift messages are never kept');
	console.log("ok: Amazon's file can come before the card's, and one charge is split into a transaction for each category");

	const unplanned = new FakeGitHub();
	const restart = await openDevice('en-US', unplanned);
	await connect(restart, unplanned);
	for (const [amount, payee, name] of [['1000', 'Northside Dental', 'Paycheck 1'], ['40', 'Corner Market', 'Groceries']] as const) {
		await restart.getByRole('button', { name: 'Add transaction' }).click();
		await restart.getByLabel('Amount').fill(amount);
		if (name === 'Paycheck 1') await restart.getByText('Received', { exact: true }).last().click();
		await restart.getByLabel('Payee', { exact: true }).fill(payee);
		await pick(categoryField(restart), name);
		await restart.getByRole('button', { name: 'Save' }).click();
	}
	await restart.locator('a.flow').click();
	assert.equal(await restart.getByRole('checkbox', { name: /^Start fresh in / }).isChecked(), true, 'without a plan, all of the spending would carry over as overspending');
	await restart.locator('.spending').getByRole('button', { name: /^Plan / }).click();
	await leftToBudget(restart, '$960.00');
	assert.match(await row(restart, 'Groceries').innerText(), /^Groceries\s+\$40\.00$/);
	await restart.getByText('Saved to GitHub').waitFor();
	assert.match(unplanned.files['budget.json'] ?? '', /"freshFrom": "\d{4}-\d\d"/);
	await restart.getByRole('link', { name: 'Settings' }).click();
	await restart.getByRole('button', { name: 'Carry everything over again' }).click();
	assert.equal(await restart.getByRole('heading', { name: 'Fresh start' }).count(), 0);
	await restart.getByRole('link', { name: 'Back to your budget' }).click();
	await restart.getByRole('button', { name: 'Next month' }).click();
	assert.match(await row(restart, 'Groceries').innerText(), /-\$40\.00 carried in\s+\$0\.00$/);
	console.log('ok: someone with no plan turns a month of spending into a fresh one, and can carry everything over after all');

	const oaxaca = new FakeGitHub();
	const spanish = await openDevice('es-MX', oaxaca);
	await spanish.getByText('Este es un presupuesto de ejemplo.').waitFor();
	assert.match(await row(spanish, 'Supermercado').innerText(), /\$188\.00$/);
	assert.equal(await spanish.evaluate(() => document.documentElement.lang), 'es');
	await spanish.getByRole('link', { name: 'Crear tu propio presupuesto' }).click();
	await spanish.getByLabel('Dirección de tu repositorio').fill(`https://github.com/${oaxaca.repo}`);
	await spanish.getByLabel('Tu clave').fill('ghp_test');
	await spanish.getByRole('button', { name: 'Conectar' }).click();
	await spanish.getByText('Ese tipo de clave abre todos tus repositorios.').waitFor();
	await spanish.getByLabel('Tu clave').fill('github_pat_test');
	await spanish.getByRole('button', { name: 'Conectar' }).click();
	await spanish.getByText('Empieza con los ingresos que esperas.').waitFor();
	await spanish.getByText('Moneda: Peso mexicano (MXN).').waitFor();
	await spanish.getByLabel('Planeado para Sueldo 1').fill('1000');
	await spanish.getByLabel('Planeado para Sueldo 1').press('Enter');
	await spanish.getByText('Guardado en GitHub').waitFor();
	assert.match(oaxaca.files['budget.json'] ?? '', /"name": "Fondo de emergencia"/);
	await spanish.getByRole('link', { name: 'Configuración' }).click();
	await spanish.getByLabel('Idioma').selectOption({ label: 'English' });
	await spanish.getByRole('link', { name: 'Back to your budget' }).click();
	await leftToBudget(spanish, '$1,000.00');
	await spanish.getByLabel('Planned for Fondo de emergencia').waitFor();
	console.log('ok: a phone in Spanish shows Spanish, starts with Spanish categories, and can change to English');

	assert.deepEqual(crashes, []);
} finally {
	await browser.close();
	await server.close();
	rmSync(site, { recursive: true });
}
