# BudgetTree

BudgetTree is a zero-dollar budget that runs in your browser. You give every dollar of income a job, enter or import what you spend, and see what's left in each category. Your budget is saved in a private repo in your own GitHub account, because BudgetTree has no server of its own.

**[Open BudgetTree](https://joshuahenninger.github.io/BudgetTree/)**

It opens in a sample budget, so you can try everything before you connect a repo.

![A monthly budget with $0 left to budget, the sheet that adds a purchase, and the list of categories to put it in](docs/screenshot.png)

## What it does

- **Plan a month.** Enter each paycheck you expect, then give each category an amount until **Left to budget** reaches $0. When a paycheck comes in, enter it on the line you planned for it, and **Left to budget** adjusts if the amount is different. The next month starts with a copy of the plan.
- **Enter purchases quickly.** For a store you've used before, enter the amount, tap the store, and save. The category fills in by itself. You can make a new category on the spot, or choose **Unknown** and sort it out later.
- **Import from Chase or Capital One.** Download an account's activity as a CSV file and choose it in the app. It skips what you already have, fills in the stores it knows, and shows you the rest before it adds anything. The file never leaves your device.
- **See where it goes.** One screen shows what you spent this month, by category and by store. Turn it into next month's plan with one tap.
- **Carry money over.** What's left in a category stays there next month, and overspending does too. Save for Christmas or car repairs that way, or move the money back to your budget.
- **Share it with your household.** Connect each phone and computer to the same repo. Every transaction shows which device entered it.
- **Work with no signal.** Changes are saved on your device first and backed up to GitHub when the signal returns.

It doesn't connect to your bank by itself, and it doesn't split a purchase across categories.

## Start your own budget

You need a free GitHub account. Select **Start your own budget** in the app, and it walks you through these steps:

1. Make a private repo to hold your budget.
2. Name your device.
3. Make a key that opens only that repo, and paste it into the app.

To open your budget on another device or browser, select **Connect to a budget you already have**. If you saved your key in a password manager, it can fill in the connection for you. If you didn't, make another key there. If you lose a device, delete its key on GitHub. That cuts off every device that uses the same key.

On an iPhone, add BudgetTree to your home screen first and connect from there. The home screen app keeps its own key, and Safari can delete a key after about a week without a visit.

If your browser has a button or a setting that clears site data, make an exception for BudgetTree. Clearing it erases your key, along with any changes that aren't on GitHub yet.

## Use an AI agent with your budget

Your budget is plain JSON files, so an agent such as Claude Code or Codex can answer questions about it or add the purchases you missed from a card statement. The app puts the instructions for agents in your repo. [AGENTS.md](AGENTS.md) has the full guide and the file formats.

## Privacy

BudgetTree keeps your key and a copy of your budget in your browser, and the page contacts only its own address and GitHub. The [privacy page](https://joshuahenninger.github.io/BudgetTree/#privacy) has the details.

## Run your own copy

Fork this repo, then set **Settings > Pages > Source** to **GitHub Actions**. Change the two addresses at the top of [src/guide.ts](src/guide.ts) to yours.

To work on the code, you need Node 22.18 or later:

```sh
npm install
npm run dev
```

[AGENTS.md](AGENTS.md#change-the-app) lists the other commands, and [SPEC.md](SPEC.md) explains how the app works and why.

## Thanks

The idea of a free app that keeps its data in your own repo comes from [Partfolio](https://github.com/jasonhendee/partfolio) by Jason Hendee. If you track parts for a project, take a look at it.

BudgetTree has an [MIT license](LICENSE).
