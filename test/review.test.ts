import { describe, expect, test } from 'vitest';
import { type BankFile, readBankFile } from '../src/bank.ts';
import { applyEdit, describeEdits, findTransaction } from '../src/edits.ts';
import { type Books, type Transaction, changedFiles, readBooks } from '../src/files.ts';
import { viewMonth } from '../src/math.ts';
import { moneyIn } from '../src/money.ts';
import { type Choice, type ReviewRow, accountsIn, changeRow, importEdit, isReady, isUndecided, likelyAccount, restToUnknown, reviewFile, tidyName } from '../src/review.ts';
import { sampleBooks } from '../src/sample.ts';

const TODAY = '2026-12-22';
const sample = sampleBooks('2026-12');
const INCOME = new Set(['paycheck-1', 'paycheck-2']);

type Line = [day: string, text: string, amount: string, type?: string];

/** A card file with these rows. Days are in December 2026 unless they have a month. */
function card(lines: Line[]): BankFile {
	const rows = lines.map(([day, text, amount, type = 'Sale']) => {
		const date = `${day.includes('/') ? day : `12/${day}`}/2026`;
		return `${date},${date},${text},,${type},${amount},`;
	});
	return readBankFile(['Transaction Date,Post Date,Description,Category,Type,Amount,Memo', ...rows].join('\n'), moneyIn('USD', 'en-US')) as BankFile;
}

const review = (books: Books, ...lines: Line[]) => reviewFile(books, card(lines), 'card', TODAY);
const shown = (rows: ReviewRow[]) => rows.map(({ section, payee, choice }) => [section, payee, choice?.kind === 'add' ? choice.line : choice?.kind === 'same' ? choice.id : (choice?.kind ?? null)]);
const add = (line: string): Choice => ({ kind: 'add', line });

/** Reviews a file, puts every undecided row in Eating out unless `decide` says otherwise, and saves it. */
function importLines(books: Books, lines: Line[], decide: (rows: ReviewRow[]) => ReviewRow[] = (rows) => rows, account = 'card'): Books {
	const rows = decide(reviewFile(books, card(lines), account, TODAY).rows).map((row) => (row.choice ? row : { ...row, choice: add('eating-out') }));
	return applyEdit(books, importEdit(books, rows, 'Laptop'));
}

const enter = (books: Books, id: string, fields: Partial<Transaction>): Books =>
	applyEdit(books, { kind: 'transaction', id, transaction: { type: 'spent', date: '2026-12-18', amount: 500, line: 'eating-out', payee: 'Coffee Shop', by: 'Phone', edited: '2026-12-18T12:00:00.000Z', ...fields } });

const amountsFrom = (books: Books, payee: string) =>
	Object.values(books.months)
		.flatMap(({ transactions }) => Object.values(transactions))
		.filter((each) => each.payee === payee)
		.map(({ amount }) => amount);

describe('two purchases that look the same', () => {
	const coffee: Line = ['18', 'COFFEE BAR 88', '-5.00'];

	test('in one file are both added', () => {
		expect(amountsFrom(importLines(sample, [coffee, coffee]), 'Coffee Bar')).toEqual([500, 500]);
	});

	test('are not added again by a second import', () => {
		const books = importLines(sample, [coffee, coffee]);
		expect(review(books, coffee, coffee)).toEqual({ rows: [], already: 2, early: 0 });
		expect(importLines(books, [coffee, coffee])).toEqual(books);
	});

	test('add the second one when an earlier file had only the first', () => {
		const books = importLines(importLines(sample, [coffee]), [coffee, coffee]);
		expect(amountsFrom(books, 'Coffee Bar')).toEqual([500, 500]);
	});

	test('match the one someone entered, and add the other', () => {
		const books = importLines(enter(sample, 'typed', { payee: 'Coffee Bar' }), [coffee, coffee]);
		expect(amountsFrom(books, 'Coffee Bar')).toEqual([500, 500]);
		expect(books.bank.map(({ transaction }) => transaction)).toContain('typed');
	});

	test('stay decided when one was left out', () => {
		const books = importLines(sample, [coffee, coffee], ([first, second]) => [first!, { ...second!, choice: { kind: 'leave-out' } }]);
		expect(amountsFrom(books, 'Coffee Bar')).toEqual([500]);
		expect(shown(review(books, coffee, coffee).rows)).toEqual([['left-out', 'Coffee Bar', 'leave-out']]);
		expect(shown(review(books, ['19', 'COFFEE BAR 88', '-5.00']).rows), 'one that was left out teaches nothing when another was added').toEqual([['new', 'Coffee Bar', 'eating-out']]);
	});

	test('on two accounts are two purchases', () => {
		const books = importLines(importLines(sample, [coffee]), [coffee], undefined, 'checking');
		expect(amountsFrom(books, 'Coffee Bar')).toEqual([500, 500]);
	});
});

describe('importing again', () => {
	const books = importLines(sample, [['18', 'BLUE DOOR', '-31.00']]);
	const [id = ''] = books.bank.map(({ transaction }) => transaction);

	test('does not bring back a transaction that was changed or deleted', () => {
		const renamed = applyEdit(books, { kind: 'transaction', id, transaction: { ...findTransaction(books, id)!, payee: 'Dinner', amount: 3000, date: '2026-12-01', edited: '2999-01-01T00:00:00.000Z' } });
		const deleted = applyEdit(books, { kind: 'delete-transaction', id });
		for (const each of [renamed, deleted]) expect(review(each, ['18', 'BLUE DOOR', '-31.00'])).toEqual({ rows: [], already: 1, early: 0 });
	});

	test('on two devices at once adds each purchase one time', () => {
		const file: Line[] = [['19', 'BLUE DOOR', '-31.00']];
		const edits = ['Phone', 'Laptop'].map((device) => importEdit(books, reviewFile(books, card(file), 'card', TODAY).rows, device));
		expect(amountsFrom(edits.reduce(applyEdit, books), 'Blue Door')).toEqual([3100, 3100]);
		expect(edits.reduce(applyEdit, books)).toEqual(applyEdit(books, edits[0]!));
	});

	test('can add a row that was left out before', () => {
		const out = importLines(sample, [['18', 'BLUE DOOR', '-31.00']], (rows) => rows.map((row) => ({ ...row, choice: { kind: 'leave-out' } })));
		expect(amountsFrom(out, 'Blue Door')).toEqual([]);
		expect(review(out, ['18', 'BLUE DOOR', '-31.00']).rows.map(isReady), 'leaving it out again saves nothing').toEqual([false]);
		const back = importLines(out, [['18', 'BLUE DOOR', '-31.00']], (rows) => rows.map((row) => ({ ...row, choice: add('eating-out') })));
		expect(amountsFrom(back, 'Blue Door')).toEqual([3100]);
		expect(back.bank).toHaveLength(1);
	});
});

describe('a purchase someone entered', () => {
	test('is matched by payee, amount, and a day close to it, and keeps what they wrote', () => {
		const typed = enter(sample, 'typed', { payee: 'Blue Door', amount: 3100, date: '2026-12-16', note: 'Lunch with Sam' });
		expect(shown(review(typed, ['18', 'SQ *BLUE DOOR 0412', '-31.00']).rows)).toEqual([['entered', 'Blue Door', 'typed']]);
		const books = importLines(typed, [['18', 'SQ *BLUE DOOR 0412', '-31.00']]);
		expect(findTransaction(books, 'typed')).toEqual(findTransaction(typed, 'typed'));
	});

	test('with another name is matched where the person can see it', () => {
		const typed = enter(sample, 'typed', { payee: 'Walmart', amount: 6285 });
		expect(shown(review(typed, ['19', 'WM SUPERCENTER #12', '-62.85']).rows)).toEqual([['new', 'Wm Supercenter', 'typed']]);
		const books = importLines(typed, [['19', 'WM SUPERCENTER #12', '-62.85']]);
		expect(shown(review(books, ['21', 'WM SUPERCENTER #40', '-9.00']).rows), 'and the name is known from then on').toEqual([['new', 'Walmart', 'eating-out']]);
	});

	test('goes to the row with its own name when two have the same amount', () => {
		const typed = enter(sample, 'typed', { payee: 'Tea House', amount: 500 });
		const rows = review(typed, ['18', 'COFFEE BAR', '-5.00'], ['19', 'TEA HOUSE', '-5.00']).rows;
		expect(shown(rows)).toEqual([
			['entered', 'Tea House', 'typed'],
			['new', 'Coffee Bar', null],
		]);
	});

	test('is another purchase when it is a week away or went the other way', () => {
		const typed = enter(enter(sample, 'early', { payee: 'Blue Door', amount: 3100, date: '2026-12-12' }), 'refund', { payee: 'Blue Door', amount: 3100, type: 'received' });
		expect(shown(review(typed, ['18', 'BLUE DOOR', '-31.00']).rows)).toEqual([['new', 'Blue Door', 'eating-out']]);
	});

	test('with a tip added since is asked about, and takes the new amount', () => {
		const typed = enter(sample, 'typed', { payee: 'Blue Door', amount: 4000, note: 'Dinner' });
		const [row] = review(typed, ['18', 'BLUE DOOR', '-48.00']).rows;
		expect([row!.choice, row!.entered?.id]).toEqual([null, 'typed']);
		const books = importLines(typed, [['18', 'BLUE DOOR', '-48.00']], (rows) => rows.map((each) => ({ ...each, choice: { kind: 'same', id: 'typed' } })));
		expect(findTransaction(books, 'typed')).toMatchObject({ amount: 4800, note: 'Dinner', by: 'Phone', line: 'eating-out' });
		expect(amountsFrom(books, 'Blue Door')).toEqual([4800]);
	});

	test('for much less is another purchase', () => {
		const typed = enter(sample, 'typed', { payee: 'Blue Door', amount: 1000 });
		expect(review(typed, ['18', 'BLUE DOOR', '-48.00']).rows[0]!.entered).toBeNull();
	});
});

describe('names and categories', () => {
	test('come from a payee the budget already has', () => {
		expect(shown(review(sample, ['20', 'CORNER MARKET 0412 AUSTIN TX', '-62.85']).rows)).toEqual([['new', 'Corner Market', 'groceries']]);
	});

	test('are learned from an import, whatever the store number', () => {
		const books = importLines(sample, [['18', 'SQ *BLUE DOOR 1', '-31.00']], (rows) => changeRow(changeRow(rows, rows[0]!.key, { payee: 'The Blue Door' }, INCOME), rows[0]!.key, { choice: add('christmas') }, INCOME));
		expect(shown(review(books, ['20', 'SQ *BLUE DOOR 22', '-12.00']).rows)).toEqual([['new', 'The Blue Door', 'christmas']]);
		expect(shown(review(books, ['21', 'SQ *BLUE DOOR 22', '12.00', 'Return']).rows), 'a refund goes back where the purchase was').toEqual([['new', 'The Blue Door', 'christmas']]);
	});

	test('follow the last change someone made to the transaction', () => {
		const books = importLines(sample, [['18', 'BLUE DOOR', '-31.00']]);
		const id = books.bank[0]!.transaction!;
		const moved = applyEdit(books, { kind: 'transaction', id, transaction: { ...findTransaction(books, id)!, line: 'christmas', edited: '2999-01-01T00:00:00.000Z' } });
		expect(shown(review(moved, ['20', 'BLUE DOOR', '-12.00']).rows)).toEqual([['new', 'Blue Door', 'christmas']]);
	});

	test('are asked for again after Unknown, unless the shop had a category before', () => {
		const unknown = (rows: ReviewRow[]) => rows.map((row) => ({ ...row, choice: add('unknown') }));
		const books = importLines(sample, [['18', 'BLUE DOOR 1', '-31.00']], unknown);
		expect(findTransaction(books, books.bank[0]!.transaction!)).toMatchObject({ payee: 'Blue Door', line: 'unknown' });
		expect(shown(review(books, ['20', 'BLUE DOOR 2', '-12.00']).rows)).toEqual([['new', 'Blue Door', null]]);
		const sorted = importLines(importLines(sample, [['18', 'BLUE DOOR 1', '-31.00']]), [['19', 'BLUE DOOR 2', '-5.00']], unknown);
		expect(shown(review(sorted, ['20', 'BLUE DOOR 3', '-12.00']).rows)).toEqual([['new', 'Blue Door', 'eating-out']]);
	});

	test('are asked for when the category was archived', () => {
		const books = applyEdit(sample, { kind: 'category', id: 'groceries', change: { archived: true } });
		expect(shown(review(books, ['20', 'CORNER MARKET', '-62.85']).rows)).toEqual([['new', 'Corner Market', null]]);
	});

	test('fill in the other rows from the same shop, but not one the rules knew', () => {
		const { rows } = review(sample, ['18', 'BLUE DOOR 1', '-1.00'], ['19', 'BLUE DOOR 2', '-2.00'], ['20', 'CORNER MARKET', '-3.00'], ['21', 'TEA HOUSE', '-4.00']);
		const last = rows.find(({ row }) => row.text === 'BLUE DOOR 2')!.key;
		const changed = changeRow(changeRow(rows, last, { payee: 'Door' }, INCOME), last, { choice: add('christmas') }, INCOME);
		expect(shown(changed)).toEqual([
			['new', 'Tea House', null],
			['new', 'Corner Market', 'groceries'],
			['new', 'Door', 'christmas'],
			['new', 'Door', 'christmas'],
		]);
		expect(changed.map(isReady)).toEqual([false, true, true, true]);
		expect(changeRow(changed, last, { payee: ' ' }, INCOME).map(isUndecided), 'a row needs a name').toEqual([true, false, true, true]);
	});

	test('do not carry a note, or a choice made for its row, to another purchase', () => {
		const { rows } = review(sample, ['18', 'BLUE DOOR 1', '-1.00'], ['19', 'BLUE DOOR 2', '-2.00']);
		const [second, first] = rows.map(({ key }) => key);
		const noted = changeRow(rows, first!, { note: ' Lunch with Sam ' }, INCOME);
		const books = applyEdit(sample, importEdit(sample, changeRow(noted, second!, { choice: add('christmas') }, INCOME), 'Laptop'));
		const blueDoor = Object.values(books.months['2026-12']!.transactions).filter(({ payee }) => payee === 'Blue Door');
		expect(blueDoor.map(({ date, line, note }) => [date, line, note]), 'a row with only a note still follows its shop').toEqual([
			['2026-12-18', 'christmas', 'Lunch with Sam'],
			['2026-12-19', 'christmas', undefined],
		]);
	});

	test('are the same shop however the card was used', () => {
		const books = importLines(sample, [['18', 'Debit Card Purchase - TEA HOUSE 12', '-4.00']]);
		expect(shown(review(books, ['19', 'Digital Card Purchase - TEA HOUSE 12', '-5.00'], ['20', 'Debit Card Purchase - BOOK NOOK', '-9.00']).rows)).toEqual([
			['new', 'Book Nook', null],
			['new', 'Tea House', 'eating-out'],
		]);
	});

	test('of a check are its own, because the bank does not say who it paid', () => {
		const books = importLines(sample, [['18', 'CHECK 1043', '-120.00']]);
		expect(shown(review(books, ['20', 'CHECK 1044', '-80.00']).rows)).toEqual([['new', 'Check 1044', null]]);
	});

	test.each([
		['SQ *BLUE DOOR 1234 AUSTIN TX', 'Blue Door Austin'],
		["TRADER JOE'S #123 SEATTLE WA", "Trader Joe's Seattle"],
		['NETFLIX.COM 866-579-7172 CA 09/28', 'Netflix.com'],
		['ACME CORP PAYROLL PPD ID: 0000000000', 'Acme Corp Payroll'],
		['7-ELEVEN 33201', '7-Eleven'],
		['Zelle payment to Sam JPM99a1b2', 'Zelle payment to Sam'],
		['12345', '12345'],
		['Debit Card Purchase - SQ *BLUE DOOR 1165 AUSTIN TX', 'Blue Door Austin'],
		['Deposit from ACME CORP PAYROLL', 'Acme Corp Payroll'],
		['Withdrawal from CITY POWER', 'City Power'],
	])('start tidy: %s', (text, name) => {
		expect(tidyName(text)).toBe(name);
	});
});

describe('putting the undecided rows in Unknown', () => {
	const typed = enter(sample, 'typed', { payee: 'Blue Door', amount: 4000 });
	const { rows } = review(typed, ['14', 'Payment Thank You', '350.00', 'Payment'], ['15', 'TEA HOUSE 1', '-3.00'], ['16', 'TEA HOUSE 2', '-4.00'], ['17', 'BOOK NOOK', '-9.00'], ['18', 'BLUE DOOR', '-48.00'], ['20', 'CORNER MARKET', '-62.85']);
	const sorted = restToUnknown(rows);

	test('leaves the ones that are decided, and the ones that may already be entered', () => {
		expect(shown(sorted)).toEqual([
			['new', 'Corner Market', 'groceries'],
			['new', 'Blue Door', null],
			['new', 'Book Nook', 'unknown'],
			['new', 'Tea House', 'unknown'],
			['new', 'Tea House', 'unknown'],
			['left-out', 'Payment Thank You', 'leave-out'],
		]);
	});

	test('still lets one choice fill in the rest of a shop', () => {
		const tea = sorted.find(({ row }) => row.text === 'TEA HOUSE 1')!.key;
		expect(shown(changeRow(sorted, tea, { choice: add('eating-out') }, INCOME)).slice(2, 5)).toEqual([
			['new', 'Book Nook', 'unknown'],
			['new', 'Tea House', 'eating-out'],
			['new', 'Tea House', 'eating-out'],
		]);
	});

	test('saves them in Unknown', () => {
		const books = applyEdit(typed, importEdit(typed, sorted, 'Laptop'));
		expect(viewMonth(books, '2026-12', '2026-12').unknown).toEqual({ count: 3, left: -1600 });
	});
});

describe('rows to leave out', () => {
	test('are card payments, and shops that were left out every time', () => {
		const leaveOut = (rows: ReviewRow[]) => rows.map((row): ReviewRow => ({ ...row, choice: { kind: 'leave-out' } }));
		const books = importLines(sample, [['10', 'TRANSFER TO SAVINGS 111', '-200.00']], leaveOut);
		expect(books.months).toEqual(sample.months);
		expect(shown(review(books, ['20', 'TRANSFER TO SAVINGS 222', '-75.00'], ['19', 'Payment Thank You', '350.00', 'Payment']).rows).map(([section, , choice]) => [section, choice])).toEqual([
			['left-out', 'leave-out'],
			['left-out', 'leave-out'],
		]);
	});

	test('from before the budget started are only counted, so they never add a month', () => {
		const { rows, early } = review(sample, ['10/31', 'BLUE DOOR', '-31.00'], ['11/01', 'BLUE DOOR', '-32.00']);
		expect([early, rows.map(({ date }) => date)]).toEqual([1, ['2026-11-01']]);
	});
});

test('paychecks in one file go to one income line each', () => {
	const started = applyEdit(sample, { kind: 'start-month', month: '2027-01' });
	const text = ['Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #', ...['01/15', '01/01', '01/29'].map((day) => `CREDIT,${day}/2027,NORTHSIDE DENTAL PAYROLL PPD ID: 1,1700.00,ACH_CREDIT,1.00,`)].join('\n');
	const { rows } = reviewFile(started, readBankFile(text, moneyIn('USD', 'en-US')) as BankFile, 'checking', '2027-01-30');
	expect(rows.map(({ date, choice }) => [date, choice])).toEqual([
		['2027-01-29', null],
		['2027-01-15', add('paycheck-2')],
		['2027-01-01', add('paycheck-1')],
	]);
});

describe('accounts', () => {
	const [tea, door, books]: [Line, Line, Line] = [['18', 'TEA HOUSE', '-4.00'], ['19', 'BLUE DOOR', '-31.00'], ['20', 'BOOK NOOK', '-12.00']];
	const name = (before: Books, id: string, name: string) => applyEdit(before, { kind: 'account', id, name });

	test('can be named, and named again without losing what was imported', () => {
		const first = importLines(name(sample, 'a1', 'Checking'), [tea], undefined, 'a1');
		const renamed = name(first, 'a1', 'Joint checking');
		expect(accountsIn(renamed)).toEqual([{ id: 'a1', name: 'Joint checking' }]);
		expect(reviewFile(renamed, card([tea]), 'a1', TODAY)).toEqual({ rows: [], already: 1, early: 0 });
		expect(describeEdits(first, renamed, [{ kind: 'account', id: 'a1', name: 'Joint checking' }])).toBe('Name the account Joint checking');
	});

	test('go by their id until someone names them', () => {
		const imported = importLines(name(sample, 'a1', 'Checking'), [tea], undefined, '1234');
		expect(accountsIn(imported)).toEqual([{ id: 'a1', name: 'Checking' }, { id: '1234', name: '1234' }]);
		expect(accountsIn(name(imported, '1234', 'Card'))).toEqual([{ id: 'a1', name: 'Checking' }, { id: '1234', name: 'Card' }]);
	});

	test('are guessed from the rows a file shares with what was imported', () => {
		const imported = importLines(importLines(sample, [tea], undefined, 'checking'), [tea, door], undefined, 'card');
		expect(likelyAccount(imported, card([tea, door, books]))).toEqual({ id: 'card', rows: 2 });
		expect(likelyAccount(imported, card([books]))).toBeNull();
	});

	test('have their own file, which reads back', () => {
		const named = name(sample, 'a1', 'Checking');
		expect(changedFiles(sample, named)).toEqual({ 'bank/accounts.json': `${JSON.stringify({ accounts: [{ id: 'a1', name: 'Checking' }] }, null, 2)}\n` });
		expect(readBooks(changedFiles(null, named))).toEqual({ books: named });
	});
});

describe('saving', () => {
	const lines: Line[] = [['18', 'CORNER MARKET', '-31.00'], ['19', 'CORNER MARKET', '-9.00'], ['20', 'TEA HOUSE', '-4.00']];
	const { rows } = review(sample, ...lines);
	const edit = importEdit(sample, rows, 'Laptop');
	const books = applyEdit(sample, edit);

	test('takes the money out of the category and leaves undecided rows for next time', () => {
		const groceries = (each: Books) => viewMonth(each, '2026-12', '2026-12').groups[2]!.categories[0]!.left;
		expect(groceries(sample) - groceries(books)).toBe(4000);
		expect(shown(review(books, ...lines).rows)).toEqual([['new', 'Tea House', null]]);
		expect(describeEdits(sample, books, [edit])).toBe('Import 2 transactions');
	});

	test('writes the rows to the file for their month, and reads them back', () => {
		const files = changedFiles(sample, books);
		expect(Object.keys(files)).toEqual(['months/2026-12.json', 'bank/2026-12.json']);
		expect(JSON.parse(files['bank/2026-12.json']!).rows).toEqual([
			{ account: 'card', date: '2026-12-18', amount: -3100, text: 'CORNER MARKET', transaction: Object.keys(edit.transactions)[0] },
			{ account: 'card', date: '2026-12-19', amount: -900, text: 'CORNER MARKET', transaction: Object.keys(edit.transactions)[1] },
		]);
		expect(readBooks(changedFiles(null, books))).toEqual({ books });
	});
});
