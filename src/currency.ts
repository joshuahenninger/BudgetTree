/*
    12/22/26 - JMH

    The files store amounts in the currency's smallest unit, so 1250 is $12.50 but ¥1,250.
    Browsers disagree with ISO 4217, and with each other, about how many decimals some currencies have.
    This table is ISO's, so an amount means the same thing on every device.

    Reason: Changing a currency's decimals here changes the value of every amount already saved in it.
*/
const BY_DECIMALS: [decimals: number, codes: string][] = [
	[0, 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'],
	[
		2,
		`AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CNY COP CRC CUP CVE CZK DKK DOP
		DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR
		LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB
		SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG YER
		ZAR ZMW ZWG`,
	],
	[3, 'BHD IQD JOD KWD LYD OMR TND'],
];

const DECIMALS = new Map(BY_DECIMALS.flatMap(([decimals, codes]) => codes.split(/\s+/).map((code) => [code, decimals] as const)));

/** The currency of a budget that doesn't name one. */
export const DEFAULT_CURRENCY = 'USD';

/** The code of every currency a budget can use, such as "EUR". */
export const CURRENCIES: readonly string[] = [...DECIMALS.keys()].sort();

/** How many decimals the currency's amounts have. */
export const decimalsOf = (currency: string = DEFAULT_CURRENCY): number => DECIMALS.get(currency) ?? 2;

const NAMES = new Intl.DisplayNames('en', { type: 'currency' });

/** Such as "Euro (EUR)". */
export const currencyName = (currency: string = DEFAULT_CURRENCY) => `${NAMES.of(currency)} (${currency})`;

/** Countries that share a currency. */
const SHARED: Record<string, string> = {
	EUR: 'AD AT AX BE BG BL CY DE EE ES FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT',
	XOF: 'BF BJ CI GW ML NE SN TG',
	XAF: 'CF CG CM GA GQ TD',
	XPF: 'NC PF WF',
	XCD: 'AG AI DM GD KN LC MS VC',
	XCG: 'CW SX',
	AUD: 'CC CX HM KI NF NR TV',
	NZD: 'CK NU PN TK',
	NOK: 'BV SJ',
	DKK: 'FO GL',
	GBP: 'GG IM JE',
	CHF: 'LI',
	ILS: 'PS',
	MAD: 'EH',
	USD: 'BQ EC',
};

/** The currency that people in a country, such as "DE", most likely use. */
export function guessCurrency(country: string | undefined): string {
	if (!country) return DEFAULT_CURRENCY;
	const shared = Object.keys(SHARED).find((code) => SHARED[code]!.split(' ').includes(country));
	// Most codes start with their country's, such as JPY for JP.
	return shared ?? CURRENCIES.find((code) => code.startsWith(country)) ?? DEFAULT_CURRENCY;
}
