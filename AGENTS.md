# BudgetTree: agent guide

BudgetTree is a zero-dollar budgeting web app. Every dollar of expected income gets a job, and the person enters each purchase by hand or imports it from a bank's file. The app is a static page. A person's budget is plain JSON files in their own private GitHub repo.

Use the first part of this guide to work on someone's budget. Use the last part to change the app.

## Work on a budget

You are in a budget repo when it has a `budget.json`.

### What you may do

- Read the files and answer questions about the budget.
- Change a file **only when the person asks for that change in this conversation**. Put suggestions in your reply.
- Never work out totals or balances by hand. Run `summary`, which uses the same math as the app.
- Run `validate` before every commit, and fix everything it finds.
- Run `git pull` before you start. Commit and push after a change. The app picks it up when the person opens it or comes back to it.
- Never write account numbers, passwords, or keys in the repo.

If a push is refused, the app saved something first. Pull with `git pull --rebase`, keep both sides' changes, run `validate`, and push again.

### Commands

The commands are one file that needs only a current version of Node. Save it outside the budget repo.

```sh
curl -fsSLo ~/budgettree.mjs https://joshuahenninger.github.io/BudgetTree/budgettree.mjs
node ~/budgettree.mjs summary            # this month
node ~/budgettree.mjs summary 2026-12    # another month
node ~/budgettree.mjs validate           # exits 1 when a file has a mistake
```

### Files

```
budget.json             income sources, groups, and categories
months/2026-12.json     that month's planned amounts and transactions
bank/2026-12.json       the rows of bank files that were imported, for that month
bank/accounts.json      the names of the accounts those files came from
orders/2026-12.json     the items of Amazon orders that shipped in that month
rules.json              the category for exact amounts from a payee
```

Money is a whole number of the currency's smallest unit. That is cents for dollars, so `$12.50` is `1250`. Yen have no decimals, so `¥1,250` is `1250`. Kuwaiti dinars have three, so `1.250` is `1250`. Dates look like `2026-12-22`. An id is any text that nothing else uses. The app makes ids of eight lowercase letters and digits. Never change an id, because other files point to it.

`budget.json`:

```json
{
  "version": 1,
  "income": [{ "id": "k3v9x2ab", "name": "Paycheck 1" }, { "id": "q6s2m8dw", "name": "Paycheck 2" }],
  "groups": [{ "id": "p8d1m4qz", "name": "Food" }],
  "categories": [
    { "id": "w7t2c5rn", "name": "Groceries", "group": "p8d1m4qz" },
    { "id": "h4j6y1es", "name": "Christmas", "group": "p8d1m4qz", "carryover": { "from": "2026-11", "opening": 80000 } }
  ]
}
```

- `"currency": "EUR"` after `version` names the budget's currency. Without it, the budget is in US dollars. Never change it unless the person asks, because the amounts don't convert.
- `"freshFrom": "2027-01"` after `version` and `currency` means that the budget starts fresh in that month. Nothing from an earlier month carries into it or a later one, and neither does a `carryover` with an earlier `from`. Leave it out when everything carries over. Change it only when the person asks.
- Every category carries its balance to the next month, whether it is above or below zero. So does money left to budget. An income source counts as planned until something is received on it, and then the received amount counts. When a month is over, a source with nothing received counts as zero, unless the month has no income entered at all. A change to an old month changes every month after it.
- `carryover` is only for money saved before the budget started. `opening` is the category's whole balance at the start of the month in `from`, and nothing before that month counts. Leave `carryover` out when there is none.
- Each income source is one paycheck the person expects. Enter a paycheck on the one it belongs to. Put two on the same source only if the person asks.
- The app shows income sources, groups, and the categories in a group in the order they have in this file.
- `"archived": true` hides an income source or category from new months. Archive one that any month uses. Don't delete it.

`months/2026-12.json`:

```json
{
  "planned": { "k3v9x2ab": 170000, "q6s2m8dw": 170000, "w7t2c5rn": 60000 },
  "transactions": {
    "b2n8f5ux": {
      "type": "spent",
      "date": "2026-12-22",
      "amount": 4210,
      "line": "w7t2c5rn",
      "payee": "Corner Market",
      "note": "Birthday cake",
      "by": "Claude",
      "edited": "2026-12-22T18:04:11.000Z"
    }
  }
}
```

- `planned` goes by income or category id. Leave out a line with nothing planned.
- `movedBack` is optional and goes by category id, such as `"movedBack": { "h4j6y1es": 36000 }`. It is how much of what a category carried in goes back to **Left to budget** that month. Never move back more than the category carried in.
- `type` is `"spent"` or `"received"`. `amount` is always more than zero.
- `line` is the income or category id. Money spent belongs to a category. Money received belongs to an income source, or to a category when it is a refund.
- `"line": "unknown"` is for a transaction that has no category yet. The app calls it **Unknown** and shows what is in it until someone picks a category. Use it when you can't tell the category and the person doesn't say. It is built in, so never add it to `budget.json` or plan money for it.
- `note` is optional. Leave it out when there is none.
- `by` says who entered it. Use your own name, such as `"Claude"`. Keep the old `by` when you change a transaction.
- `edited` is the time of the change in UTC. Set it to now each time you add or change a transaction. The app uses it to pick the later of two changes.
- A transaction goes in the file for the month of its `date`. To move one to another month, take it out of the old file.
- A field that isn't listed here is a mistake, and the app won't open the file.
- The files hold no totals. Don't add any.

`bank/2026-12.json`, which exists once someone imports a bank's file:

```json
{
  "rows": [
    { "account": "r5g9k1zt", "date": "2026-12-20", "amount": -4210, "text": "CORNER MARKET 0412", "transaction": "b2n8f5ux" },
    { "account": "r5g9k1zt", "date": "2026-12-20", "amount": -4210, "text": "CORNER MARKET 0412", "copy": 2 }
  ]
}
```

- The app writes these files so that importing the same days again adds nothing. Don't change them. When you change or delete a transaction, leave its row as it is.
- `account` is an id from `bank/accounts.json`. `amount` is below zero when money left the account.
- `transaction` is the transaction that the row was added as or matched with. It may be deleted since. A row without one was left out.
- `copy` numbers rows that are the same in everything else. They are separate purchases.

`bank/accounts.json`:

```json
{
  "accounts": [{ "id": "r5g9k1zt", "name": "Checking" }]
}
```

- To rename an account, change its `name` and leave its `id`. An account that isn't in this file shows its id as its name.

`orders/2026-12.json`, which exists once someone imports Amazon's file of orders:

```json
{
  "items": [
    { "order": "111-2223334-5556667", "date": "2026-12-20", "amount": 3000, "name": "Castle Set, 900 Pieces", "transaction": "c4m7t9ka" },
    { "order": "111-2223334-5556667", "date": "2026-12-20", "amount": 1250, "name": "Dish Soap" }
  ]
}
```

- The app writes these files. An item is not a transaction, and it counts for nothing in the budget.
- `date` is the day it shipped. `amount` is what was paid for it, with its tax, shipping, and discounts.
- `transaction` is the transaction that the item is part of. It may be deleted since. An item without one waits for its card charge or for someone to choose its category. One paid for with points or a gift card stays that way.
- `copy` works as it does for bank rows.
- When a charge paid for items in more than one category, it is one transaction for each category. The bank's row points to only one of them. Together they add up to the charge, so change one only if the person asks.

`rules.json`, which exists once someone saves a rule:

```json
{
  "rules": [{ "payee": "Zelle from Kent", "type": "received", "amount": 10000, "line": "w7t2c5rn" }]
}
```

- A rule gives new transactions with that exact amount from that payee its category. `line` is always a category's id. Capital letters in `payee` don't matter.
- Any other amount gets the payee's usual category, which is the one on its latest transaction with an amount that has no rule.
- Follow the rules when you add a transaction. Add, change, or delete a rule only when the person asks.
- Have only one rule for each payee, type, and amount.

To start a month that has no file, copy `planned` from the latest month before it, leave out archived lines, and start `transactions` as `{}`. Don't copy `movedBack`.

### Add purchases from a card statement

For a CSV file from Chase or Capital One, suggest **Import** on the app's Transactions screen first. It does this without an agent. For anything else:

1. Compare the statement with the transactions in the months it covers. The same amount within three days is probably the same purchase.
2. Show the person the ones that are missing, with the category you would pick for each. Use the rule for that amount in `rules.json`, or else the payee's usual category.
3. Add only the ones the person approves. Then run `validate` and `summary`.

## Change the app

```sh
npm install           # also turns on the hook that keeps private data out of commits
npm run dev
npm test              # privacy check, types, and unit tests
npm run build
npm run test:browser  # drives the built app in Chrome
```

`SPEC.md` says what the app does and why. The code in `src/` splits like this:

- `currency.ts` has the currencies and how many decimals each one has. `money.ts` reads and writes amounts. Use them instead of assuming dollars, cents, or a period before the decimals.
- `files.ts` has the file formats, `math.ts` has every number, and `edits.ts` has every change a person can make. `bank.ts` reads a bank's file, with one entry in `FORMATS` for each kind, and `review.ts` decides what each row is. `orders.ts` reads Amazon's file and matches its items to card charges. `rules.ts` has the rules for exact amounts and when to ask about one. These are pure. Put new rules there and test them there.
- `keeper.ts` holds the open budget. `shelf.ts` keeps it on the device, and `session.ts` and `github.ts` keep it on GitHub.
- The `.tsx` files are the screens.
- `text/` has every word the screens show, with one file for each language. Never put text in a screen. When you change the text in `en.ts`, change it in the other files too.
- To add a language, copy `text/es.ts`, translate it, and add it to `language.ts`, `text.ts` and `test/text.test.ts`. `npm test` fails if any text is missing.
- `cli.ts` is `summary` and `validate`. It ships with the site as `budgettree.mjs`.

This repo is public. Never commit a real budget, an email address, or a key.
