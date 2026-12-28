// Every word the app shows, in English. Each other language has a file with the same entries.
//
// **Words** between stars are bold. [Words](name) are a link. Translate the words and keep the name.
// ${name} is filled in by the app. It can go anywhere in the sentence.

export const en = {
	language: 'Language',

	save: 'Save',
	cancel: 'Cancel',
	add: 'Add',
	delete: 'Delete',
	tryAgain: 'Try again',
	privacy: 'Privacy',
	backToYourBudget: 'Back to your budget',
	useNewKey: 'Use a new key',
	deviceName: 'Device name',
	disconnect: 'Disconnect',
	aiAgents: 'AI agents',

	income: 'Income',
	planned: 'Planned',
	received: 'Received',
	spent: 'Spent',
	left: 'Left',

	/** The category of every transaction that has none yet. */
	unknown: 'Unknown',
	needCategory: (count: number) => (count === 1 ? '1 transaction needs a category' : `${count} transactions need a category`),

	opening: {
		opening: 'Opening your budget…',
		failed: "Your budget didn't open",
	},

	confirmDisconnect: (waiting: number) => {
		const loss =
			waiting === 0
				? 'Your budget stays on GitHub.'
				: waiting === 1
					? 'One change is not on GitHub yet, and disconnecting deletes it.'
					: `${waiting} changes are not on GitHub yet, and disconnecting deletes them.`;
		return `Disconnect this device? ${loss} You will need a key to connect again.`;
	},

	backup: {
		offline: 'Offline',
		offlineSaved: 'Offline. Saved on this device',
		cantCheck: "Can't check GitHub",
		savedToGitHub: 'Saved to GitHub',
		saving: 'Saving…',
		savedHere: 'Saved on this device',
		stillSafe: 'Your latest changes are safe on this device, but they are not on GitHub yet.',
	},

	budget: {
		sample: '**This is a sample budget.** Try anything. Your changes stay in this browser.',
		startYourOwn: 'Start your own budget',
		connectExisting: 'Connect to a budget you already have',
		resetSample: 'Reset the sample',
		settings: 'Settings',
		month: 'Month',
		previousMonth: 'Previous month',
		nextMonth: 'Next month',
		leftToBudget: 'Left to budget',
		overIncome: 'Over your income.',
		giveItAJob: 'Give this money a job.',
		allHasAJob: 'All your money has a job.',
		startWithIncome: 'Start with the income you expect.',
		fromLastMonth: (amount: string) => `Includes ${amount} from last month.`,
		amountsAreIn: (currency: string) => `Amounts are in ${currency}. [Change](settings)`,
		notStarted: (month: string, before: string) => `${month} hasn't started. It begins with a copy of your ${before} plan, and you change what's different.`,
		start: (month: string) => `Start ${month}`,
		planFromSpending: (month: string) => `Plan from what you spent in ${month}`,
		archived: (count: number) => `Archived (${count})`,
		undo: 'Undo',
		views: 'Views',
		budget: 'Budget',
		addTransaction: 'Add transaction',
		plusAdd: '+ Add',
		transactions: 'Transactions',
		thisDevice: 'This device',
	},

	/** Short messages after a change. */
	notices: {
		saved: 'Saved',
		received: (name: string, amount: string) => `${name}: ${amount} received`,
		left: (name: string, amount: string) => `${name}: ${amount} left`,
		planned: (name: string, amount: string) => `${name}: ${amount} planned`,
		plannedMonth: (month: string) => `${month} is planned from what you spent`,
		planIsBack: (month: string) => `${month} has the plan it had before`,
		inMonth: (message: string, month: string) => `${message} in ${month}`,
		deleted: (payee: string, amount: string) => `Deleted ${payee} ${amount}`,
		isBack: (payee: string) => `${payee} is back`,
	},

	plan: {
		plannedFor: (name: string) => `Planned for ${name}`,
		/** A button that changes a category's plan to what was spent. */
		matchSpent: (amount: string) => `Match ${amount} spent`,
		amountHelp: (example: string) => `Enter an amount, such as ${example}`,
		archivedIncome: 'archived',
		extra: (amount: string) => `${amount} extra`,
		short: (amount: string) => `${amount} short`,
		archivedCategory: 'archived',
		carriedIn: (amount: string) => `${amount} carried in`,
		movedBack: (amount: string) => `${amount} moved back`,
		addIncome: 'Add income',
		addCategory: 'Add category',
		addGroup: 'Add group',
		/** The group for categories whose own group is gone. */
		other: 'Other',
	},

	move: {
		move: 'Move',
		place: (place: number, count: number) => `${place} of ${count}`,
		up: 'Up',
		down: 'Down',
		done: 'Done',
	},

	item: {
		newIncome: 'New income',
		newGroup: 'New group',
		newCategory: 'New category',
		moveUpOrDown: 'Move up or down',
		name: 'Name',
		incomeHelp: 'Add one for each paycheck you expect, or for other money you receive. It counts as planned until you enter what came in.',
		group: 'Group',
		chooseGroup: 'Choose a group',
		savedBefore: (month: string) => `Already saved before ${month}`,
		moveBack: (month: string) => `Move back to your budget in ${month}`,
		moveBackHelp: (most: string) => `Up to ${most}. It adds to Left to budget, so you can give it another job.`,
		archive: 'Archive',
		bringBack: 'Bring back',
		archiveHelp: "Archiving hides it from new months. Months that used it don't change.",
		archiveCategoryHelp: "Archiving hides it from new months once its balance is zero. Months that used it don't change.",
		groupInUse: 'To delete this group, move its categories to another one first.',
	},

	transaction: {
		new: 'New transaction',
		amount: 'Amount',
		direction: 'Which way the money went',
		payee: 'Payee',
		usedPayees: 'Payees you have used',
		category: 'Category',
		chooseCategory: 'Choose a category',
		plusCategory: '+ New category',
		plusIncome: '+ New income',
		searchCategories: 'Search categories',
		expecting: (amount: string) => `expecting ${amount}`,
		date: 'Date',
		account: 'Account',
		note: 'Note (optional)',
		needsAmount: (example: string) => `Enter an amount, such as ${example}`,
		needsPayee: 'Enter who you paid.',
		needsPayer: 'Enter who paid you.',
		needsCategory: 'Choose a category, or Unknown.',
		needsDate: 'Choose a date.',
		enteredOn: (device: string) => `Entered on ${device}.`,
	},

	list: {
		left: (amount: string) => `${amount} left`,
		received: (amount: string) => `${amount} received`,
		edit: 'Edit',
		import: 'Import',
		searchLabel: 'Search this month',
		search: (month: string) => `Search ${month}`,
		searchThese: 'Search these transactions',
		noMatch: (month: string) => `Nothing in ${month} matches.`,
		noneMatch: 'None of these match.',
		allSorted: 'Every transaction has a category.',
		empty: (month: string) => `No transactions in ${month} yet.`,
		emptyFor: (name: string, month: string) => `No ${name} transactions in ${month} yet.`,
	},

	/** What came in and went out in one month. */
	spending: {
		title: 'Where your money went',
		/** Opens this screen from the budget. */
		open: 'See where it went',
		moreIn: (amount: string) => `${amount} more came in than went out.`,
		moreOut: (amount: string) => `${amount} more went out than came in.`,
		even: 'As much came in as went out.',
		empty: (month: string) => `Nothing spent in ${month} yet.`,
		purchases: (count: number) => (count === 0 ? 'Only refunds' : count === 1 ? '1 purchase' : `${count} purchases`),
		seeTransactions: 'See these transactions',
		planTitle: (month: string) => `Make this your plan for ${month}`,
		planHelp: (month: string) => `${month} gets these amounts, and you change the ones you want to be different. Categories you spent nothing from keep their plan. Income with no plan gets what came in.`,
		notOver: (month: string) => `${month} isn't over, so these amounts can still grow.`,
		unknownLeftOut: "What is in Unknown won't be in the plan until you [give it a category](unknown).",
		startFresh: (month: string) => `Start fresh in ${month}`,
		startFreshHelp: 'Nothing from before then carries over, including overspending and money left in a category. If you have savings, enter them on their category afterward.',
		plan: (month: string) => `Plan ${month}`,
	},

	/** Rules that give one exact amount from a payee its category, and the question about a new one. */
	rules: {
		ask: (payee: string) => `Remember this for ${payee}?`,
		always: (amount: string, category: string) => `${amount} is always ${category}`,
		both: 'Both',
		others: (category: string) => `Other amounts are ${category}`,
		othersAsk: 'You choose a category for other amounts',
		none: "Don't save a rule",
		askChange: (payee: string) => `Change the rule for ${payee}?`,
		current: (amount: string, category: string) => `Your rule says ${amount} is ${category}.`,
		once: 'Just this once',
		new: 'New rule',
		replaces: (amount: string, category: string) => `You already have a rule that ${amount} is ${category}. Saving replaces it.`,
		moveToo: (count: number, category: string) => (count === 1 ? `Also move 1 matching transaction from this month to ${category}` : `Also move ${count} matching transactions from this month to ${category}`),
		moved: (count: number, category: string) => (count === 1 ? `Moved 1 transaction to ${category}.` : `Moved ${count} transactions to ${category}.`),
	},

	/** Bringing in transactions from a bank's file. */
	import: {
		title: 'Import from your bank',
		back: 'Back to your transactions',
		step1: 'On [chase.com](chase) or [capitalone.com](capitalOne), open an account and select the button that downloads its transactions.',
		step2: 'Choose **CSV** as the file type, then the dates, and download it. Dates you already imported are fine, because nothing is added twice.',
		step3: 'Choose that file here and say which account it is from. Then check the transactions before you add them.',
		choose: 'Choose a file',
		another: 'Choose another file',
		computer: "You may need a computer for this, because your bank's phone app may not offer the file.",
		stays: "The file stays on this device. Your budget keeps each transaction's date, amount, and description from the bank, and the name you give the account.",

		unknownFormat: "This isn't a CSV file of account activity from Chase or Capital One, or of orders from Amazon.",
		badRow: (row: number) => `BudgetTree can't read the date or amount in row ${row} of this file, so it imported nothing.`,

		accounts: 'Your accounts',
		accountsHelp: 'Renaming an account keeps everything you imported from it.',
		accountName: 'Account name',
		whichAccount: 'Which account is this file from?',
		chooseAccount: 'Choose an account',
		newAccount: 'A new account',
		nameAccount: 'Name this account',
		accountExample: 'Such as Chase checking',
		nameTaken: 'You already have an account with this name.',
		needsName: 'Name the account',
		elsewhere: (count: number, account: string) => `${count === 1 ? '1 of these is' : `${count} of these are`} already in ${account}. If the file is from ${account}, choose it, so that nothing is added twice.`,

		inFile: (count: number, file: string) => `${file} has ${count === 1 ? '1 transaction' : `${count} transactions`}.`,
		already: (count: number) => (count === 1 ? '1 was imported before.' : `${count} were imported before.`),
		pending: (count: number) => (count === 1 ? '1 is still pending, so it will be in a later file.' : `${count} are still pending, so they will be in a later file.`),
		early: (count: number) => (count === 1 ? '1 is from before your budget started.' : `${count} are from before your budget started.`),
		nothingNew: 'Nothing in it is new.',

		toReview: (count: number) => `To review (${count})`,
		/** Only for two or more. */
		restToUnknown: (count: number) => `Set ${count} to Unknown`,
		entered: (count: number) => `You already entered these (${count})`,
		enteredHelp: 'They keep the name, date, and category you gave them.',
		leftOut: (count: number) => `Left out (${count})`,
		leftOutHelp: 'These are card payments, or they are like ones you left out before. To add one, choose a category for it.',

		youEntered: (purchase: string, day: string) => `You entered ${purchase} on ${day}.`,
		changesTo: (amount: string) => `If this is the same purchase, that amount changes to ${amount}.`,
		alike: (count: number) => `${count} look the same in this file. Each one is its own purchase.`,
		same: (purchase: string) => `Same as ${purchase}`,
		leaveOut: 'Leave out',
		addNote: 'Add a note',

		undecided: (count: number) => (count === 1 ? '1 needs your choice' : `${count} need your choice`),
		add: (count: number) => `Add ${count}`,
		added: (count: number) => (count === 1 ? 'Added 1 transaction.' : `Added ${count} transactions.`),
	},

	orders: {
		title: 'What you bought on Amazon',
		help: "Your bank shows only what Amazon charged. Amazon can send you a file of what was in each order. [Ask Amazon for your data](amazon) and pick your orders. When the file is ready, choose the one called **Order History.csv** here. You can import it before or after your bank's file.",
		stays: "The file stays on this device. Your budget keeps each item's name, price, ship date, and order number. It never keeps the addresses or gift messages.",
		saved: (count: number) => (count === 1 ? 'Saved 1 item from Amazon.' : `Saved ${count} items from Amazon.`),
		nothingNew: 'Nothing in this file is new.',
		waiting: (count: number) =>
			count === 1
				? "1 has no matching charge yet, so it doesn't change your budget. If you paid with points or a gift card, it stays that way."
				: `${count} have no matching charge yet, so they don't change your budget. Any that you paid for with points or a gift card stay that way.`,
		inCharge: (names: string) => `This paid for ${names}. You can sort that after you add it.`,
		toSort: (count: number) => `Amazon charges to sort (${count})`,
		toSortHelp: 'Choose a category for each item. A charge with more than one category becomes one transaction for each.',
		save: (count: number) => (count ? `Sort ${count}` : 'Sort'),
		sorted: (count: number) => (count === 1 ? 'Sorted 1 charge.' : `Sorted ${count} charges.`),
	},

	connect: {
		backToSample: 'Back to the sample',
		tagline: 'Give every dollar a job.',
		newKeyFor: (repo: string) => `Give this device a new key for **${repo}**. Your budget stays as it is, and so do changes that aren't on GitHub yet.`,
		intro:
			'Your budget lives in a private repo, which is a folder in your own free GitHub account. BudgetTree has no server, so only you and the people you share that repo with can see it. It starts with common categories and no amounts, and nothing from the sample carries over.',
		introExisting:
			"This opens the budget you already have, with everything that was backed up to GitHub. Nothing from the sample is added to it.",
		savedKey: "If you saved your key in a password manager, tap the address in step 1 and pick it there. It fills in the address and the key. Check the device name, and then connect. If you didn't, follow the steps to make a new key.",
		iphoneFirst:
			"**Add BudgetTree to your home screen before you connect.** Tap Share, then **Add to Home Screen**, and connect in the app that appears. Apple keeps that app's key apart from your browser's, and the browser can forget a key after about a week without a visit.",

		repoTitle: 'Make a place for your budget',
		repoSteps:
			"[Make a private repo on GitHub](newRepo). Keep it **Private** and select **Create repository**. Then paste its address here. If you already have a budget, [connect to it instead](existing).",
		repoTitleExisting: 'Find your budget',
		repoStepsExisting: '[Open your list of repos on GitHub](yourRepos) and choose the private one that holds your budget. It is called budgettree-data unless you gave it another name. Copy its address and paste it here.',
		repoAddress: "Your repo's address",
		repoExample: 'github.com/yourname/budgettree-data',

		deviceTitle: 'Name this device',
		deviceHelp: 'If you share your budget, the name shows who entered each purchase.',

		keyTitle: 'Make a key for this device',
		keyHelp: "The key opens only your budget's repo. BudgetTree keeps it on this device and sends it only to GitHub.",
		keySteps: '[Make a key on GitHub](newKey). Most of the page is filled in. You do three things:',
		keyNeedsRepo: "Enter your repo's address in step 1 to get the link.",
		keyStep1: "Under **Repository access**, choose **Only select repositories** and pick your budget's repo.",
		keyStep2: 'Under **Permissions**, check that **Contents** says **Read and write**.',
		keyStep3: 'Select **Generate token** and copy the key. GitHub shows it only once.',
		yourKey: 'Your key',
		saveKey: 'If your browser offers to save this as a password, you can accept. Then it can fill in the address and the key the next time you connect.',
		keepData: "If your browser has a button or a setting that clears site data, make an exception for this site. Clearing it erases your key, along with any changes that aren't on GitHub yet.",

		connect: 'Connect',
		connecting: 'Connecting…',
		moreDevices:
			"Make a separate key for each device if you can. To cut a device off, delete its key on GitHub. That also cuts off any other device that uses the same key. A spouse doesn't need a GitHub account. Make a second key in yours and paste it on their device.",

		notARepo: "That doesn't look like a repo's address. It should look like github.com/yourname/budgettree-data",
		notAKey: "That doesn't look like a GitHub key. It should start with github_pat_",
		opensEverything: 'That kind of key opens every repo you have. Use the link above to make one that opens only your budget.',
		/** Shows on GitHub, beside the key. */
		keyDescription: 'Lets BudgetTree on this device read and save your budget.',
	},

	/** First guesses at a device's name. */
	devices: {
		androidPhone: 'Android phone',
		androidTablet: 'Android tablet',
		windows: 'Windows computer',
		other: 'Computer',
	},

	settings: {
		settings: 'Settings',
		thisDevice: 'This device',
		deviceHelp: 'New transactions show this name. The ones you already entered keep the old one.',
		currency: 'Currency',
		currencyLabel: "This budget's currency",
		currencyHelp: "Everyone who uses this budget sees the same currency. Changing it doesn't convert your amounts.",
		currencyLimit: 'Your budget already has amounts, so the list leaves out currencies with a different number of decimals.',
		freshStart: 'Fresh start',
		freshStartHelp: (month: string) => `Your budget starts fresh in ${month}. Nothing from before then carries over.`,
		carryAgain: 'Carry everything over again',
		rules: 'Rules for exact amounts',
		rulesHelp: "New transactions with these amounts get these categories. A payee's other amounts get its usual category. Past transactions stay where they are, unless you choose to move this month's when you save a rule.",
		addRule: 'Add rule',
		backup: 'Backup',
		backupStatus: (status: string, repo: string) => `**${status}**. Your budget is in [${repo}](repo).`,
		backUpNow: 'Back up now',
		homeScreen: 'Home screen',
		homeScreenIphone:
			"Tap Share, then **Add to Home Screen**. The home screen app needs its own key, because Apple keeps its storage apart from Safari's. Use the app after that, because Safari forgets a key after about a week without a visit.",
		homeScreenOther: "Open your browser's menu and choose **Install** or **Add to home screen**. BudgetTree then opens like an app, even with no signal.",
		agents:
			'Your budget is plain files, so an agent such as Claude Code or Codex can answer questions about it and enter purchases from a card statement. Copy your repo to your computer with this command, then open the folder in your agent. The rules it needs are already in there.',
		copy: 'Copy',
		copied: 'Copied',
		agentsPrivacy: "The agent uses your own GitHub sign-in, never this device's key. What it reads goes to the company that runs it.",
		disconnectHelp:
			'This deletes the key and the copy of your budget from this device. The budget stays on GitHub. To make sure nobody can use the key again, delete it on GitHub too.',
		yourKeys: 'Your keys on GitHub',
	},

	privacyPage: {
		back: 'Back to the budget',
		intro: 'BudgetTree has no server and no accounts. We never receive your budget, your key, or anything about how you use the app.',
		whereTitle: 'Where your budget is',
		where:
			'Your budget is in a private repo in your own GitHub account, with a copy in this browser. Anyone who can open that repo can read it. The files are not encrypted beyond what GitHub does, so never enter account numbers or passwords.',
		history: 'GitHub keeps the history of every change. A transaction you delete leaves the budget but stays in that history.',
		bankFiles:
			"When you import a bank's file, the page reads it on your device and never sends the file anywhere. Your budget keeps each transaction's date, amount, and description from the bank, and the name you gave the account. That is how it knows not to add one twice.",
		orderFiles:
			"A file of Amazon orders also stays on your device. Your budget keeps each item's name, price, ship date, and order number, and nothing else from the file.",
		keyTitle: 'Your key',
		key: "The key opens only the repo you chose. BudgetTree keeps it in this browser and sends it to GitHub and nowhere else. If you save it in a password manager, that has a copy too, and may share it with your other devices. If you lose a device, delete its key on GitHub and that device can't open the repo anymore. It may still show the copy it has.",
		contactsTitle: 'What this page contacts',
		contacts:
			"The page can contact only its own address and GitHub's. It has no ads, no analytics, and no code from other sites. GitHub hosts the page and sees visits to it, as any web host does. [GitHub's privacy statement](github) covers that.",
		sharedStorage:
			'Every page at joshuahenninger.github.io shares one browser storage, so another page published there could read what BudgetTree keeps in this browser. You can also run your own copy from [the source code](source).',
		agents: 'BudgetTree never sends your budget to an AI service. If you open your budget with an agent, what it reads goes to the company that runs it.',
	},

	problems: {
		offline: "Can't reach GitHub. Check your connection, then try again.",
		badKey: "GitHub didn't accept your key. It may have expired or been deleted.",
		busy: 'GitHub is asking us to slow down. Wait a few minutes, then try again.',
		noAccess: (repo: string) => `Your key can't open ${repo}. Check the address, and check that the key includes that repo.`,
		readOnly: (repo: string) => `Your key can open ${repo} but can't save to it. Set the key's Contents permission to Read and write.`,
		github: (status: number) => `GitHub answered with an error (${status}). Try again in a minute.`,
		publicRepo: (repo: string) => `${repo} is public, so anyone could read your budget. Make it private on GitHub first.`,
		changedElsewhere: 'Your budget changed on another device.',
		budgetGone: (repo: string) => `GitHub no longer shows a budget in ${repo}. Check that the repo is still there and that your key includes it.`,
		otherFiles: (repo: string) => `${repo} already holds other files, and none of them is a budget. Make a new private repo just for your budget.`,
		noBudget: (repo: string) => `There is no budget in ${repo}, so nothing was changed. Check that you chose the right repo.`,
		badFile: (mistake: string) => `There is a problem in ${mistake}.`,
		unexpected: (message: string) => `Something went wrong: ${message}`,
	},

	/** What a new budget starts with. */
	starter: {
		income: ['Paycheck 1', 'Paycheck 2'],
		groups: [
			{ name: 'Giving', categories: ['Church', 'Charity'] },
			{ name: 'Housing', categories: ['Rent or mortgage', 'Utilities', 'Phone and internet'] },
			{ name: 'Food', categories: ['Groceries', 'Eating out'] },
			{ name: 'Transportation', categories: ['Gas', 'Insurance', 'Maintenance'] },
			{ name: 'Personal', categories: ['Clothing', 'Health', 'Fun money'] },
			{ name: 'Saving up', categories: ['Emergency fund', 'Christmas'] },
		],
	},

	/** The made-up budget that visitors try. */
	sample: {
		paycheck1: 'Paycheck 1',
		paycheck2: 'Paycheck 2',
		giving: 'Giving',
		housing: 'Housing',
		food: 'Food',
		savingUp: 'Saving up',
		tithe: 'Tithe',
		rent: 'Rent',
		utilities: 'Utilities',
		groceries: 'Groceries',
		eatingOut: 'Eating out',
		christmas: 'Christmas',
		carRepairs: 'Car repairs',
		employer: 'Northside Dental',
		landlord: 'Maple Street Apartments',
		church: 'Church',
		market: 'Corner Market',
		power: 'City Power',
		tacos: 'Taco Stand',
		pizza: 'Pizza Night',
		toys: 'Toy Shop',
		laptop: 'Laptop',
		samsPhone: "Sam's phone",
		alexsPhone: "Alex's phone",
	},
};

export type Text = typeof en;
