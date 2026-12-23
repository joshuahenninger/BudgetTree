import { describe, expect, test } from 'vitest';
import { type BankFile, readChase } from '../src/chase.ts';
import { moneyIn } from '../src/money.ts';

const CARD = 'Transaction Date,Post Date,Description,Category,Type,Amount,Memo';
const CHECKING = 'Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #';
const NAME = 'Chase1234_Activity20261201_20261221_20261222.CSV';

const read = (header: string, lines: string[], name = NAME) => readChase(name, [header, ...lines].join('\r\n'), moneyIn('USD', 'en-US'));
const rowsOf = (header: string, ...lines: string[]) => (read(header, lines) as BankFile).rows;

describe('a card file', () => {
	test('gives each purchase, refund, and payment', () => {
		expect(
			rowsOf(
				CARD,
				"12/18/2026,12/20/2026,SQ *BLUE  DOOR,Food & Drink,Sale,-31.00,",
				'12/17/2026,12/18/2026,"CORNER MARKET, INC ""EAST""",Groceries,Return,1204.5,',
				'12/15/2026,12/15/2026,Payment Thank You - Web,,Payment,350.00,',
			),
		).toEqual([
			{ row: { account: '1234', date: '2026-12-18', amount: -3100, text: 'SQ *BLUE DOOR' }, date: '2026-12-18', payment: false },
			{ row: { account: '1234', date: '2026-12-17', amount: 120450, text: 'CORNER MARKET, INC "EAST"' }, date: '2026-12-17', payment: false },
			{ row: { account: '1234', date: '2026-12-15', amount: 35000, text: 'Payment Thank You - Web' }, date: '2026-12-15', payment: true },
		]);
	});

	test('numbers the rows that look the same', () => {
		const coffee = '12/18/2026,12/19/2026,COFFEE,Food & Drink,Sale,-5.00,';
		const tea = '12/18/2026,12/19/2026,TEA,Food & Drink,Sale,-5.00,';
		expect(rowsOf(CARD, coffee, tea, coffee, coffee).map(({ row }) => [row.text, row.copy])).toEqual([
			['COFFEE', undefined],
			['TEA', undefined],
			['COFFEE', 2],
			['COFFEE', 3],
		]);
	});

	test('can have more columns, in another order', () => {
		expect(rowsOf('Card,Amount,Description,Post Date,Transaction Date', '9999,-5.00,COFFEE,12/19/2026,12/18/2026')[0]!.row).toEqual({ account: '1234', date: '2026-12-18', amount: -500, text: 'COFFEE' });
	});
});

describe('a checking file', () => {
	test('uses the purchase date at the end of the text, and keeps the bank date in the row', () => {
		const [market, newYear, rent] = rowsOf(
			CHECKING,
			'DEBIT,12/01/2026,"CORNER MARKET AUSTIN TX            11/30",-14.20,DEBIT_CARD,500.00,,',
			'DEBIT,01/02/2027,"CORNER MARKET AUSTIN TX            12/31",-8.00,DEBIT_CARD,492.00,,',
			'DEBIT,12/05/2026,"INVOICE 01/15",-9.00,ACH_DEBIT,483.00,,',
		);
		expect([market!.row.date, market!.date]).toEqual(['2026-12-01', '2026-11-30']);
		expect(newYear!.date).toBe('2026-12-31');
		expect(rent!.date, 'a date far from the bank date is something else').toBe('2026-12-05');
	});

	test('leaves out rows that are still pending', () => {
		const file = read(CHECKING, ['DEBIT,12/20/2026,COFFEE,-5.00,DEBIT_CARD, ,,', 'DEBIT,12/18/2026,TEA,-4.00,DEBIT_CARD,96.00,,']) as BankFile;
		expect([file.pending, file.rows.map(({ row }) => row.text)]).toEqual([1, ['TEA']]);
	});

	test('keeps every row when the file shows no balances', () => {
		const file = read(CHECKING, ['DEBIT,12/20/2026,COFFEE,-5.00,DEBIT_CARD,,,', 'DEBIT,12/18/2026,TEA,-4.00,DEBIT_CARD,,,']) as BankFile;
		expect([file.pending, file.rows.length]).toEqual([0, 2]);
	});
});

describe('a file that cannot be used', () => {
	test.each([
		['another kind of file', 'Date,Payee,Total', ['12/18/2026,COFFEE,5'], NAME, { problem: 'not-chase' }],
		['a renamed file', CARD, ['12/18/2026,12/19/2026,COFFEE,,Sale,-5.00,'], 'december.csv', { problem: 'no-account' }],
		['an amount that is not one', CARD, ['12/18/2026,12/19/2026,COFFEE,,Sale,-5.00,', '12/18/2026,12/19/2026,TEA,,Sale,five,'], NAME, { problem: 'bad-row', number: 3 }],
		['a missing amount', CARD, ['12/18/2026,12/19/2026,COFFEE,,Sale,,'], NAME, { problem: 'bad-row', number: 2 }],
		['a date that does not exist', CARD, ['02/30/2026,12/19/2026,COFFEE,,Sale,-5.00,'], NAME, { problem: 'bad-row', number: 2 }],
	])('is refused: %s', (_, header, lines, name, problem) => {
		expect(read(header, lines, name)).toEqual(problem);
	});

	test('an empty one has no rows', () => {
		expect(read(CARD, ['', ''])).toEqual({ account: '1234', rows: [], pending: 0 });
		expect(readChase(NAME, '', moneyIn('USD', 'en-US'))).toEqual({ problem: 'not-chase' });
	});
});
