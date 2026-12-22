import { expect, test } from 'vitest';
import { CURRENCIES, guessCurrency } from '../src/currency.ts';
import { moneyIn } from '../src/money.ts';

test.each([
	['250', 25000],
	['$1,250.50', 125050],
	['19.9', 1990],
	['.05', 5],
	['12.', 1200],
	['', 0],
	['12,50', 1250],
	['1.250,50', 125050],
	['1,250', 125000],
	['1,234,567.89', 123456789],
	['usd 20', 2000],
	['1.999', null],
	['-5', null],
	['ten', null],
	['€5', null],
	['1.2.3', null],
	['1,25,0', null],
])('in dollars, typing %j means %j', (text, amount) => {
	expect(moneyIn('USD', 'en-US').parse(text)).toBe(amount);
});

test.each<[locale: string, currency: string, text: string, amount: number | null]>([
	['de-DE', 'EUR', '1.250,50', 125050],
	['de-DE', 'EUR', '1.250', 125000],
	['de-DE', 'EUR', '12.50', 1250],
	['de-DE', 'EUR', '19,99 €', 1999],
	['fr-FR', 'EUR', '1 250,5', 125050],
	['de-CH', 'CHF', "1'250.50", 125050],
	['en-IN', 'INR', '1,25,000.50', 12500050],
	['da-DK', 'DKK', '1.250,50 kr.', 125050],
	['ja-JP', 'JPY', '1,250', 1250],
	['ja-JP', 'JPY', '１２５０円', null],
	['ja-JP', 'JPY', '￥１２５０', 1250],
	['ja-JP', 'JPY', '12.50', null],
	['en-KW', 'KWD', '1.2', 1200],
	['ar-EG', 'EGP', '١٬٢٥٠٫٥٠', 125050],
	['ar-EG', 'EGP', '1250.50', 125050],
])('%s in %s, typing %j means %j', (locale, currency, text, amount) => {
	expect(moneyIn(currency, locale).parse(text)).toBe(amount);
});

test('an amount shows all of its decimals, the way the country writes it', () => {
	const plain = (locale: string, currency: string, amount: number) => moneyIn(currency, locale).format(amount).replace(/\s/g, ' ');
	expect([340000, 125050, 5, -1300, 0].map((amount) => plain('en-US', 'USD', amount))).toEqual(['$3,400.00', '$1,250.50', '$0.05', '-$13.00', '$0.00']);
	expect(plain('de-DE', 'EUR', -125050)).toBe('-1.250,50 €');
	expect(plain('en-CA', 'CAD', 125050)).toBe('$1,250.50');
	expect(plain('en-US', 'JPY', 1250)).toBe('¥1,250');
	expect(plain('en-US', 'KWD', 1250)).toBe('KWD 1.250');
	expect(plain('sr-Latn-RS', 'RSD', 125050)).toBe('1.250,50 RSD');
});

test('every currency reads back what it shows, in every country tried', () => {
	const locales = `en-US en-GB en-IN en-ZA de-DE de-AT de-CH fr-FR fr-CH fr-CA es-ES es-MX pt-BR pt-PT pt-CV it-IT it-CH nl-NL da-DK nb-NO sv-SE fi-FI is-IS
		pl-PL cs-CZ hu-HU ro-RO bg-BG hr-HR sr-RS el-GR ru-RU uk-UA tr-TR he-IL ar-EG ar-SA ar-KW ar-MA fa-IR ur-PK hi-IN mr-IN bn-BD ne-NP ta-IN my-MM th-TH vi-VN id-ID
		ms-MY fil-PH ja-JP ko-KR zh-CN zh-TW ka-GE hy-AM az-AZ kk-KZ uz-UZ am-ET sw-KE et-EE lv-LV lt-LT`.split(/\s+/);
	const wrong = locales.flatMap((locale) =>
		CURRENCIES.flatMap((currency) => {
			const { format, parse } = moneyIn(currency, locale);
			return [0, 5, 1250, 123456, 123456789].filter((amount) => parse(format(amount)) !== amount).map((amount) => `${locale} ${currency} ${amount} ${format(amount)}`);
		}),
	);
	expect(wrong).toEqual([]);
});

test('a search finds an amount with or without its separators', () => {
	const found = moneyIn('EUR', 'de-DE').searchable(125050);
	expect(['1.250,50 €', '1250,50', '1250.50'].filter((text) => found.includes(text))).toEqual(['1.250,50 €', '1250,50', '1250.50']);
});

test('a new budget starts in the money of the country', () => {
	expect(['US', 'DE', 'GB', 'JP', 'SN', 'EC', 'PR', undefined].map(guessCurrency)).toEqual(['USD', 'EUR', 'GBP', 'JPY', 'XOF', 'USD', 'USD', 'USD']);
});
