# BudgetTree spec, version 1

Approved December 22, 2026.

BudgetTree is a web app for zero-dollar budgeting. You plan a month until every dollar of income has a job, then enter or import what you spend. It has no server. Your budget is a few plain files in a private GitHub repo that you own.

## Decisions so far

| Decision | Choice |
|---|---|
| App code | A public repo, hosted free on GitHub Pages |
| Budget data | A separate private repo in each user's own GitHub account |
| Connecting | A GitHub key (fine-grained access token) limited to that one repo, pasted once per device or filled in by a password manager |
| Budgeting method | A monthly plan. What's left in each category carries over to the next month |
| Sharing | One household budget on several devices. Each transaction shows which device entered it |
| First visit | A sample budget opens right away and stays until the device connects to a repo |
| Bank transactions | A file that you download from Chase or Capital One and import. Fixed rules sort it, and nothing connects to the bank |
| AI agents | An agent can read and edit the budget files by following a published guide |
| Stack | A website built with React, TypeScript, and Vite. Capacitor can package it as a phone app later |

[Partfolio](https://github.com/jasonhendee/partfolio) already uses this model for parts lists, and it works. BudgetTree follows its approach to connecting, storage, the demo, and agents. Any code copied from it keeps its MIT copyright notice.

## How a month works

- **Left to budget** is your income minus everything planned for categories, plus anything you moved back and anything left to budget last month. The goal is $0. The app shows this number at the top of the budget at all times.
- **Left in a category** is last month's balance plus what you planned, minus what you spent, plus any refunds.
- **Everything carries over.** Money left in a category stays there, and so does overspending. If you overspend by $13.00, next month has $13.00 less until you plan extra to cover it. There is nothing to turn on, and nothing you have to do when a month ends.
- **Moving money back** is optional. To use what a category carried in for something else, move some or all of it back to your budget. That raises **Left to budget** this month, and you give the money another job.
- **Starting fresh** in a month means that nothing from before it carries over: not overspending, not money left in a category, and not money left to budget. The earlier months still show what you planned and spent. Money you still have saved goes on its category as an opening amount.
- **Money you saved before you started** goes on the category as an opening amount.
- **Unknown** is a built-in category for transactions that don't have one yet. What's in it counts as spent, so the totals stay right, but no money can be planned for it.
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

  Received $3,400.00    Spent $3,527.00      See where it went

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

Money always shows all of its decimals. Tap a planned amount to change it. On a phone the field empties and shows the old amount in gray, so what you type replaces it. If you type nothing, the amount stays.

While you are in a category's planned amount, a button over it offers what was spent, such as **Match $163.00 spent**. One tap changes the plan to that amount, whether it was more or less than you planned, and **Undo** puts the old amount back. **Left to budget** changes by the difference. What the category carried in stays, so overspending from an earlier month still shows until you cover it or match that month too. The button only shows when something was spent and the plan is different.

Tap a category name to see what it has left and its transactions, where **+ Add** starts a new one in that category. **Edit** there renames the category, moves it, archives it, enters an amount you had already saved, or moves money back to the budget. Income sources work the same way. Tap a group name to rename it or move it.

**Unknown** shows above the income while any transaction needs a category, with how many there are and their total. Tap it to see them, including the ones from earlier months, and give each one a category. It goes away when none are left. It can't be renamed, archived, or deleted. A transaction whose category was deleted on another device lands here too.

Above the income is what came in and went out so far this month. These are real amounts, not planned ones, and they show once there are any. Tap them to open **Spending**.

**Move up or down** puts Up and Down buttons at the bottom of the screen, where they stay put while the category, income source, or group moves. The order is the same in every month.

### Add a transaction

This is the screen that has to be excellent. It opens as a sheet from the bottom on a phone and as a dialog on a computer.

1. Enter the amount. The number keypad is already open.
2. Enter the payee. The app suggests payees you have used before.
3. Choose the category. The app fills in the one you last used for that payee, or the one whose transactions you have open. An amount that has [a rule](#rules-for-exact-amounts) gets the rule's category.
4. Add a note if you want one.
5. Save. The date is today unless you change it.

The category field opens a list that looks like the budget. Each group is a heading over its own box, and each category shows what it has left. It isn't a standard list field, because phones draw those their own way, and the groups there look like more categories.

A search box stays at the top of the list. It narrows the list to names that contain what you type, without regard to capitals or accents, and Enter picks the first one. From a keyboard, the arrow keys move through the list, and typing goes to the search box from anywhere in it. On a phone the keyboard stays closed until you tap the box, because it would cover most of the list.

The list starts with **+ New category** and **Unknown**. **+ New category** also shows when a search finds nothing. It asks for a name and a group, and then goes back to the transaction with that category chosen. **Unknown** is for when you don't know yet. The app never suggests Unknown, even for a payee that is in it.

For money received, the list also starts with **+ New income**, for money you didn't plan on. It asks only for a name, and then goes back with that income source chosen. Nothing is planned for it, so all of the money goes to **Left to budget**. It stays in your income list until you archive it.

A switch changes **Spent** to **Received**, for income and refunds. For a payee that has paid you before, the app picks the income line that hasn't come in yet and expects about that much. The list shows what each one expects.

### Transactions

This is the month's list, newest first, with a search box that finds a payee, note, category, device, or amount. Each one shows the device that entered it. Tap one to edit or delete it. Deleting offers **Undo**. One that a bank file added or matched also shows its account when you open it. Every part of a split Amazon charge shows the account that was charged.

**Import** beside the search box opens the import screen.

### Spending

This screen shows where one month's money went. It is for someone who doesn't have a plan yet and wants to make one from what they really spend. The arrows at the top change the month.

- **Received** and **Spent** are the month's totals, with the difference under them. A refund to a category lowers what was spent. Money received with no category counts as received until someone gives it one.
- Each category shows what was spent and how many purchases that was, with the most spent first. Tap one to see who the money went to.
- **Plan January 2027**, under December's list, makes the amounts next month's plan. A category with nothing spent keeps its plan, because it may be for saving. An income source with no plan gets what came in. **Undo** puts the old plan back.
- The same button can start the next month fresh. That is already checked when this month had no plan, because all of its spending would carry over as overspending. Otherwise it starts off.
- A month that hasn't started has a button that opens this screen for the month before.

### Import from your bank

You download an account's activity from chase.com or capitalone.com as a CSV file, choose that file here, and say which account it is from. Card, checking, and savings files work, and the app tells them apart by their column names. The page reads it on your device and never sends it anywhere. Nothing is saved until you select **Add**.

You name an account the first time you import from it, and pick it from a list after that. **Your accounts** on this screen renames one. The file's name doesn't matter.

- When the file has rows that an account already has, the app picks that account for you.
- If you pick a different one, the app warns you, because those rows would be added twice.
- When the file shares no rows with any account, you pick one yourself.

The app sorts the rows with fixed rules, in this order:

1. **Pending.** These wait for a later file, because the bank can still change them.
2. **From before your budget's first month.** The app only counts them, because adding one would start an earlier month.
3. **Imported before.** The app skips them, even if you changed or deleted the transaction since. A row you left out stays under **Left out**, in case you want it after all.
4. **Card payments.** These are left out, because they move money between your own accounts.
5. **Already entered.** The amount is the same, the date is within five days, and the payee is the same. Your name, date, category, and note stay. If only the amount and date match, the row stays in the main list, set to **Same as** that purchase, so that you can see the guess.
6. **Raised since you entered it.** The payee is the same and the bank's amount is up to half again as much, as with a tip. The app asks whether it is the same purchase. If it is, the amount changes to the bank's.
7. **Left out every time before.** A shop or transfer whose rows were all left out is left out again.
8. **New.** You check the name, choose a category, and add it.

Rows in one file that look the same are separate purchases. The app numbers them, so if you buy two $5.00 coffees on one day, both are added, and importing that day again adds neither. If an earlier file had one and this file has two, it adds one. When you entered one yourself, it matches one row and the other is new.

For a new row, the app fills in the name and category from the last time that shop was imported, or from a payee whose name is in the bank's text. Store numbers, dates, and order numbers don't count as part of the shop. A paycheck goes to the next income line that waits for one. When you name a shop or choose its category, the other new rows from that shop follow. Checks never do, because the bank doesn't say who they paid.

- A Chase debit card row has the purchase date in its text, and the app uses it. Other checking rows have only the bank's date.
- Capital One 360 starts a row's text with how the money moved, such as "Debit Card Purchase - ". That isn't part of the shop's name.
- The category list has **+ New category** and **Unknown** here too, and **+ New income** for money received.
- **Add a note** on a row opens a field for one. A note belongs to that purchase, so the other rows from the shop don't get it. A row that matches a purchase you already entered keeps the note you wrote then.
- When two or more rows have no category, one button sets them all to Unknown. It skips a row that asks whether you already entered it, because adding that one could count the purchase twice.
- A row that you don't decide isn't saved, so the next import asks about it again.
- **Left out** and **Already entered** are folded under the list. You can open them and choose a category for a row to add it after all.
- A file that has one row the app can't read is refused, and the app names the row.

### What you bought on Amazon

A bank's file says only what Amazon charged. Amazon's own file, **Order History.csv**, says what was in each order. You choose it on the same import screen, before or after the bank's file, and the result is the same.

Amazon's file never adds a transaction. The app saves the items at once, and they wait until a charge matches them. Only a real charge counts as spent, so an order that you paid for with points or a gift card changes nothing.

- Items match a charge when they are from one order, add up to exactly the charge, and shipped within five days of it. The whole order and everything that shipped on one day come first. After that, the app tries the items one at a time, and in every combination when the order has six or fewer.
- The charge has to be from a bank's file. One that you typed in waits until the bank's file has it too.
- A row in a bank's file that matches items shows their names. It goes to **Unknown**, not to the category Amazon had last, unless its amount has a rule.
- **Amazon charges to sort** on the import screen lists each matched charge with its items. You choose a category for each item. If the charge already has a category, the items start with it.
- A charge with items in two categories becomes two transactions that add up to it. The names of the items go in the note.
- If someone changed or deleted the charge on another device in the meantime, sorting it does nothing.
- The app skips items that were cancelled, haven't shipped, or were paid for in another currency, and items from before the budget started.
- It keeps each item's name, amount, ship date, and order number. It never keeps the file's addresses, gift messages, or payment details.
- Refunds aren't in this file. They come from the bank's file like any other refund.

### Rules for exact amounts

Some payees send or take money for more than one thing. Say that $100.00 from Kent is always for the phone bill, and any other amount from Kent is for eating out. A rule gives one exact amount from a payee its own category. The payee's other amounts get its usual category, which is the last one you used for an amount that has no rule.

The app asks about a rule when you replace the category that the payee usually gets, on the import screen or when you add or edit a transaction. After $100.00 in Phone and internet, choosing Eating out for $35.00 offers these:

- $100.00 is always Phone and internet. Other amounts are Eating out.
- $35.00 is always Eating out. Other amounts are Phone and internet.
- Both. You choose a category for other amounts.
- Don't save a rule. The $35.00 still goes to Eating out.

**Cancel** goes back and changes nothing.

- When the usual category has had several amounts, the only rule offered is the one for the new amount.
- The app doesn't ask when the two amounts are the same, when the payee has no usual category, or about income sources.
- Choosing another category for an amount that has a rule asks whether to change the rule or do it just this once.
- A rule matches the payee's name, the exact amount, and whether the money was spent or received. Saved transactions stay where they are, unless you choose to move this month's in **Settings**.
- On the import screen, an answer also fills in the other rows from that shop again, except the ones you chose yourself. The rule is saved when you select **Add**.
- **Settings** lists the rules by payee. You can add one there, or open one to change its payee, amount, direction, or category, or to delete it.
- If a rule there becomes the same as another one, the app says which one it replaces before you save.
- When transactions this month match the rule but are in another category, the app lists them with the day and category of each. A checkbox moves them all to the rule's category when you save. It starts off, and other months never change.
- Deleting a category deletes its rules. While a category is archived, its rules do nothing.

### Sample budget

A new visitor lands in a sample budget, with no setup screen first. A note at the top says that it is a sample and that changes stay in this browser. The note links to **Connect**, once to start a budget and once to open one that is already on GitHub.

The sample stays until this device connects to a repo. Nothing from the sample carries over. Disconnecting brings back a fresh sample.

### Connect

Numbered steps link to GitHub's new-repo page and new-key page with the fields already filled in. GitHub does not let a link preselect the repo for a key, so that step tells you what to choose.

A new repo starts with common categories and no amounts.

**Connect to a budget you already have** is the same page for another device or browser. Its first step finds the repo instead of making one. If that repo has no budget, the app says so and changes nothing.

A browser or password manager can save the connection like any other sign-in, with the repo's address as the username and the key as the password. On a new browser it fills in both, so you don't have to find the repo or make a key. The app fills in the device name itself, starting with a guess such as "Android phone". It asks browsers and password managers not to, because devices that share a saved sign-in need different names. The page to replace an expired key updates the same entry. Saving is up to the person, because a password manager that syncs can put one key on several devices, and deleting that key cuts them all off.

Clearing a browser's site data erases the key and any changes that aren't on GitHub yet, so **Connect** tells people to make an exception for the site. The directions name no browser, because each one calls this something else.

The app refuses to connect to a public repo. It checks again each time it syncs, and stops syncing if the repo was made public.

### Settings

Settings has this device's name and language, the budget's currency, the month that the budget starts fresh in, if there is one, with a button to carry everything over again, the rules for exact amounts, the backup status, the agent instructions, the privacy page, and **Disconnect**.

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
	bank/2026-12.json       the bank rows from that month that you imported or left out
	bank/accounts.json      the names you gave the accounts you import from
	orders/2026-12.json     the items of Amazon orders that shipped in that month
	rules.json              the category for exact amounts from a payee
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
	freshFrom?: Month; // nothing from before this month carries into it or a later one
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
	line: string; // the income or category id, or "unknown"
	payee: string;
	note?: string;
	by: string; // the device that entered it
	edited: string; // the time of the last edit
}

// bank/2026-12.json
interface BankFile {
	rows: BankRow[];
}

interface BankRow {
	account: string; // the account's id
	date: Day; // the bank's date, which can differ from the transaction's
	amount: Amount; // below zero when money left the account
	text: string; // what the bank wrote
	copy?: number; // 2 for the second row that is the same in everything above
	transaction?: string; // the transaction it became, or left out when you left it out
}

// bank/accounts.json
interface AccountsFile {
	accounts: { id: string; name: string }[]; // an account that isn't here goes by its id
}

// orders/2026-12.json
interface OrdersFile {
	items: OrderItem[];
}

interface OrderItem {
	order: string; // the order's number
	date: Day; // the day it shipped
	amount: Amount; // with its tax, shipping, and discounts
	name: string;
	copy?: number; // 2 for the second item that is the same in everything above
	transaction?: string; // the transaction it is part of, or left out while it waits
}

// rules.json
interface RulesFile {
	rules: { payee: string; type: 'spent' | 'received'; amount: Amount; line: string }[]; // the category for that exact amount
}
```

The files follow these rules:

- Money is stored as whole cents, or the smallest unit of another currency, so totals never pick up rounding errors. The app has its own list of how many decimals each currency has, from ISO 4217, because browsers disagree about some of them.
- The files hold only what someone entered. The app works out totals and carryover balances each time, so they cannot disagree with the transactions.
- An income source or category with history can be archived but not deleted. It still shows in the months where it holds money.
- A field that BudgetTree does not know is a mistake. The app refuses the file, because saving it would erase the field.
- Money spent always belongs to a category. Money received belongs to an income source, or to a category when it is a refund.
- A bank row stays when its transaction is deleted. That is how the app knows not to add it again. Two devices that import the same file add each row once.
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

For a bank that **Import** can't read, you can hand an agent a statement and ask it to add the transactions you are missing.

## Privacy and security

- The page is allowed to contact only its own address and `api.github.com`. It has no analytics, ads, or outside scripts.
- The app keeps the key only in that device's browser. A password manager has a copy too, if the person saves one there. The key opens one repo and expires after a year. Deleting it on GitHub cuts off every device that uses it.
- The files are not encrypted beyond what GitHub does. Anyone who can open the repo can read the budget. Never enter account numbers. An import saves the name you give the account and the bank's description of each row.
- A deleted transaction stays in the repo's history.
- An agent sends what it reads to the company that runs it. The privacy page says so.
- All GitHub Pages sites on one account share browser storage. Another site published under `joshuahenninger.github.io` could read a BudgetTree key, so publish only code you trust there, or give BudgetTree its own domain.
- An automatic check blocks emails, keys, and real budget data from the public repo. Commits use a GitHub no-reply address.

### Adding a spouse's device

GitHub does not let someone who is only a collaborator use this kind of key on your repo. The budget's owner makes a second key and pastes it on the spouse's device. The spouse does not need a GitHub account.

## Not in version 1

- Automatic connections to banks and credit cards, and files from banks other than Chase and Capital One
- App store or desktop apps. The website works on a phone, and you can add it to the home screen. Capacitor can package the same screens for the app stores later.
- A **Sign in with GitHub** button, which needs a small server
- Splitting one transaction across categories, except for an Amazon charge whose items are known
- Repeating transactions
- Charts, and reports that cover more than one month
- Account balances, debt payoff, and savings goals
- More than one budget per device
- Languages other than English and Spanish. Each one is a file of text.
- More than one currency in a budget, and exchange rates

## Technical choices

- **React, TypeScript, and Vite.** React leaves two ways to make a phone app. Capacitor can package the same screens, or React Native can replace the screens and keep the budget math and syncing.
- **Plain CSS, with no component library.** There are five screens. The app supports light and dark mode.
- **Budget math in its own module.** It has no screen or network code, so the app, the agent commands, and the tests all use it.
- **Browser local storage for the device's copy.** A year at 100 transactions a month should take about 300 KB, or 500 KB when they are all imported (both are estimates), and browsers allow about 5 MB. One small module does all the reading and writing, so a phone app can switch to the phone's secure storage without other changes.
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
