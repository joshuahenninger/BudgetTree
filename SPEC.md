# BudgetTree spec, version 1

Approved December 22, 2026.

BudgetTree is a web app for zero-dollar budgeting. You plan a month until every dollar of income has a job, then enter what you spend. It has no server. Your budget is a few plain files in a private GitHub repo that you own.

## Decisions so far

| Decision | Choice |
|---|---|
| App code | A public repo, hosted free on GitHub Pages |
| Budget data | A separate private repo in each user's own GitHub account |
| Connecting | A GitHub key (fine-grained access token) limited to that one repo, pasted once per device |
| Budgeting method | A monthly plan. What's left in each category carries over to the next month |
| Sharing | One household budget on several devices. Each transaction shows which device entered it |
| First visit | A sample budget opens right away and stays until the device connects to a repo |
| AI agents | An agent can read and edit the budget files by following a published guide |
| Stack | A website built with React, TypeScript, and Vite. Capacitor can package it as a phone app later |

[Partfolio](https://github.com/jasonhendee/partfolio) already uses this model for parts lists, and it works. BudgetTree follows its approach to connecting, storage, the demo, and agents. Any code copied from it keeps its MIT copyright notice.

## How a month works

- **Left to budget** is your income minus everything planned for categories, plus anything you moved back and anything left to budget last month. The goal is $0. The app shows this number at the top of the budget at all times.
- **Left in a category** is last month's balance plus what you planned, minus what you spent, plus any refunds.
- **Everything carries over.** Money left in a category stays there, and so does overspending. If you overspend by $13.00, next month has $13.00 less until you plan extra to cover it. There is nothing to turn on, and nothing you have to do when a month ends.
- **Moving money back** is optional. To use what a category carried in for something else, move some or all of it back to your budget. That raises **Left to budget** this month, and you give the money another job.
- **Money you saved before you started** goes on the category as an opening amount.
- **Starting a month** copies the planned amounts from the month before. You then adjust them.
- **Each income line is one paycheck you expect.** You plan every paycheck up front, such as Paycheck 1 and Paycheck 2. Each counts as planned until you enter what came in, and then the real amount counts right away. The app shows the difference under it, such as `$20.00 extra` or `$50.00 short`.
- **Income that never came** stops counting when the month ends.
- **A month with no income entered** keeps its plan, so you can enter only what you spend.

BudgetTree does not track account balances. It cannot tell you that planned income has not arrived yet, beyond showing planned and received side by side.

## Screens

### Budget

This is the home screen. It shows one month.

```
  <  December 2026  >                    Left to budget  $0.00

  INCOME                          Planned     Received
  Paycheck 1                    $1,700.00    $1,700.00
  Paycheck 2                    $1,700.00    $1,700.00

  GIVING                          Planned         Left
  Tithe                           $520.00        $0.00

  HOUSING
  Rent                          $1,650.00        $0.00
  Utilities                       $230.00      $112.00

  FOOD
  Groceries   $24.00 carried in   $600.00      $188.00
  Eating out                      $150.00      -$13.00

  SAVING UP
  Christmas   $900.00 carried in  $100.00      $360.00
  Car repairs $450.00 carried in  $150.00      $600.00

      Budget            ( + Add )          Transactions
```

Money always shows all of its decimals. Tap a planned amount to change it. Tap a category name to see what it has left and its transactions, where **+ Add** starts a new one in that category. **Edit** there renames the category, moves it, archives it, enters an amount you had already saved, or moves money back to the budget. Income sources work the same way. Tap a group name to rename it or move it.

**Move up or down** puts Up and Down buttons at the bottom of the screen, where they stay put while the category, income source, or group moves. The order is the same in every month.

### Add a transaction

This is the screen that has to be excellent. It opens as a sheet from the bottom on a phone and as a dialog on a computer.

1. Enter the amount. The number keypad is already open.
2. Enter the payee. The app suggests payees you have used before.
3. Choose the category. The app fills in the one you last used for that payee, or the one whose transactions you have open.
4. Save. The date is today unless you change it.

A switch changes **Spent** to **Received**, for income and refunds. For a payee that has paid you before, the app picks the income line that hasn't come in yet and expects about that much. The list shows what each one expects.

### Transactions

This is the month's list, newest first, with a search box that finds a payee, note, category, device, or amount. Each one shows the device that entered it. Tap one to edit or delete it. Deleting offers **Undo**.

### Sample budget

A new visitor lands in a sample budget, with no setup screen first. A note at the top says that it is a sample and that changes stay in this browser. The note links to **Connect**.

The sample stays until this device connects to a repo. Nothing from the sample carries over. Disconnecting brings back a fresh sample.

### Connect

Numbered steps link to GitHub's new-repo page and new-key page with the fields already filled in. GitHub does not let a link preselect the repo for a key, so that step tells you what to choose.

A new repo starts with common categories and no amounts.

The app refuses to connect to a public repo.

### Settings

Settings has this device's name and language, the budget's currency, the backup status, the agent instructions, the privacy page, and **Disconnect**.

### Currencies and countries

Each budget has one currency, and everyone who uses the budget sees the same one. A new budget and the sample start in the currency of the country the device is set to. **Settings** changes it.

- Changing the currency changes the symbol and never converts an amount. Once a budget has amounts, **Settings** offers only currencies with the same number of decimals. Otherwise $12.50 would turn into ¥1,250.
- Each device writes numbers its own way. The same amount is `€1,250.50` on an American phone and `1.250,50 €` on a German one.
- You can type an amount with a comma or a period before the decimals on any device, because a phone's keypad may offer only one of them.
- Dates put the day or the month first, as the country does.
- When amounts are too long to fit beside a name on a phone, they go under it.

### Languages

The app is in English and Spanish. It starts in the first language on the device's list that it knows, or in English. **Settings** changes the language for that device only, and so does the menu under the sample budget. Two people can share one budget in two languages.

- Names that a person typed stay as they typed them. A new budget starts with categories in the language of the device that made it.
- GitHub's own pages are only in English, so the setup steps give the names of GitHub's buttons in English.
- The history on GitHub, the agent rules, and the commands are in English.

### Home screen

The app can go on a phone's home screen, and it opens there with no signal. When it opens with a signal, it shows the newest version.

On an iPhone, [Apple keeps a home screen app's storage apart from Safari's](https://webkit.org/tracking-prevention/), so the home screen app needs its own key. Safari also deletes a site's storage after seven days of use without a visit, and home screen apps are exempt. **Connect** therefore tells iPhone owners to add the app to the home screen first.

## Data files

```
budgettree-data/            your private repo
	budget.json             income sources, groups, and categories
	months/2026-12.json     that month's planned amounts and transactions
	AGENTS.md               written by the app, points agents to the guide
	CLAUDE.md               written by the app, so Claude Code finds the guide too
```

```ts
type Amount = number; // a whole number of the currency's smallest unit
type Month = string; // "2026-12"
type Day = string; // "2026-12-22"

// budget.json
interface Budget {
	version: 1;
	currency?: string; // such as "EUR", or left out for US dollars
	income: { id: string; name: string; archived?: true }[];
	groups: { id: string; name: string }[];
	categories: Category[];
}

interface Category {
	id: string;
	name: string;
	group: string;
	archived?: true;
	carryover?: { from: Month; opening: Amount }; // what it already had at the start of a month
}

// months/2026-12.json
interface MonthFile {
	planned: Record<string, Amount>; // by income or category id
	movedBack?: Record<string, Amount>; // carried-in money that went back to the budget, by category id
	transactions: Record<string, Transaction>; // by transaction id
}

interface Transaction {
	type: 'spent' | 'received';
	date: Day;
	amount: Amount; // always positive
	line: string; // the income or category id
	payee: string;
	note?: string;
	by: string; // the device that entered it
	edited: string; // the time of the last edit
}
```

The files follow these rules:

- Money is stored as whole cents, or the smallest unit of another currency, so totals never pick up rounding errors. The app has its own list of how many decimals each currency has, from ISO 4217, because browsers disagree about some of them.
- The files hold only what someone entered. The app works out totals and carryover balances each time, so they cannot disagree with the transactions.
- An income source or category with history can be archived but not deleted. It still shows in the months where it holds money.
- A field that BudgetTree does not know is a mistake. The app refuses the file, because saving it would erase the field.
- Money spent always belongs to a category. Money received belongs to an income source, or to a category when it is a refund.
- `version` lets a later release upgrade old files when it opens them.

## Saving and syncing

1. Every change saves in the browser first. The app never waits on the network.
2. The app backs up to GitHub five seconds after your last change, or at once when you put the page away. All changed files go in one commit.
3. The app checks GitHub for changes when you open it or return to it.
4. The app keeps each change as a small step, such as "plan $650 for Groceries in December". If another device saved first, the app takes the newer budget and repeats your waiting steps on it. Two new transactions both survive. If both devices changed the same planned amount or category, the last backup wins. If both changed the same transaction, the later change wins. GitHub's history keeps the other one.
5. If a backup fails, the app says so and keeps the change on the device. It tries again every minute, when the signal returns, and when you come back to the page.

Five cases need particular care:

- **Edits during a backup.** An edit made while a backup is running must survive. The app records exactly what it sent and keeps anything newer for the next backup.
- **Timing.** People enter a purchase and put the phone away, so the app waits only five seconds before it backs up.
- **Moving a transaction to another month.** If one device moves it while another edits it, a copy could end up in both months. The app keeps only the copy with the latest `edited` time.
- **Two tabs.** Tabs share the browser's storage. Each waiting step is stored by itself, so one tab never erases another's, and only one tab backs up at a time.
- **An expired key.** A new key replaces the old one without touching the changes that wait on the device.

## AI agents

The budget is plain files, so an agent such as Claude Code or Codex can clone the data repo and work on it. It uses your own GitHub sign-in, never the app's key.

- `AGENTS.md` in the app repo documents the file formats and the rules. The main rule is that an agent changes only what you asked it to change.
- The app writes a short `AGENTS.md` and `CLAUDE.md` into your data repo with its first backup, and never replaces ones that are already there. An agent that opens the folder finds the rules without a pasted prompt.
- Two commands keep agents from doing the math themselves. `summary` prints a month's numbers with the same code the app uses. `validate` checks every file for mistakes. Both are in one file, `budgettree.mjs`, which the site serves. It needs only Node.

Until bank connections exist, you can hand an agent a card statement and ask it to add the transactions you are missing.

## Privacy and security

- The page is allowed to contact only its own address and `api.github.com`. It has no analytics, ads, or outside scripts.
- The key stays in that device's browser. It opens one repo and expires after a year. Deleting it on GitHub cuts the device off.
- The files are not encrypted beyond what GitHub does. Anyone who can open the repo can read the budget. Never enter account numbers.
- A deleted transaction stays in the repo's history.
- An agent sends what it reads to the company that runs it. The privacy page says so.
- All GitHub Pages sites on one account share browser storage. Another site published under `joshuahenninger.github.io` could read a BudgetTree key, so publish only code you trust there, or give BudgetTree its own domain.
- An automatic check blocks emails, keys, and real budget data from the public repo. Commits use a GitHub no-reply address.

### Adding a spouse's device

GitHub does not let someone who is only a collaborator use this kind of key on your repo. The budget's owner makes a second key and pastes it on the spouse's device. The spouse does not need a GitHub account.

## Not in version 1

- Bank and credit card connections
- App store or desktop apps. The website works on a phone, and you can add it to the home screen. Capacitor can package the same screens for the app stores later.
- A **Sign in with GitHub** button, which needs a small server
- Splitting one transaction across categories
- Repeating transactions
- Reports and charts
- Account balances, debt payoff, and savings goals
- More than one budget per device
- Languages other than English and Spanish. Each one is a file of text.
- More than one currency in a budget, and exchange rates

## Technical choices

- **React, TypeScript, and Vite.** React leaves two ways to make a phone app. Capacitor can package the same screens, or React Native can replace the screens and keep the budget math and syncing.
- **Plain CSS, with no component library.** There are five screens. The app supports light and dark mode.
- **Budget math in its own module.** It has no screen or network code, so the app, the agent commands, and the tests all use it.
- **Browser local storage for the device's copy.** A year at 100 transactions a month should take about 300 KB (an estimate), and browsers allow about 5 MB. One small module does all the reading and writing, so a phone app can switch to the phone's secure storage without other changes.
- **A service worker,** so the app opens in a store with no signal.
- **GitHub Actions** runs the tests and publishes on every push to `main`.
- **MIT license.**

## Build order

Each step ends with something to check before the next one starts.

1. **Live page and connection.** The app is on GitHub Pages and opens in the sample budget. From a phone, it connects to a test repo with a limited key, saves a value, and reads it back.
2. **Budget math and files.** Tests cover left to budget, carryover across months, refunds, and starting a month. `summary` and `validate` work.
3. **Budget screen.** You can plan a full month in the sample and reach $0.
4. **Transactions.** You can add, edit, delete, and find them in the sample.
5. **Syncing.** Two devices edit the same month at once and both keep every transaction. A test makes an edit during a backup and proves that it survives.
6. **Finishing.** This covers the agent guide, the privacy page, offline use, and adding the app to a phone's home screen.

## Version 1 is done when

- A new user goes from the web address to a connected, empty budget without help.
- Entering a repeat purchase takes less than 10 seconds on a phone.
- Two phones can enter purchases at the same time and lose nothing.
- A purchase entered with no signal reaches GitHub once the signal is back and the app is open.
- An agent can answer "how much is left for groceries?" with the same number the app shows.
