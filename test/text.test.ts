import { describe, expect, test } from 'vitest';
import { type Language, pickLanguage } from '../src/language.ts';
import { en } from '../src/text/en.ts';
import { es } from '../src/text/es.ts';

const TRANSLATIONS = { es };

/** Words that are right to leave the same as English. */
const SAME: Record<keyof typeof TRANSLATIONS, string[]> = { es: [] };

type Words = Record<string, string>;

/** Every piece of text by where it is, with "<1>" and "<2>" in place of the names and amounts that go in it. */
function allWords(value: unknown, at = ''): Words {
	if (typeof value === 'string') return { [at]: value };
	if (typeof value === 'function') return { [at]: value('<1>', '<2>') };
	return Object.assign({}, ...Object.entries(value as object).map(([key, each]) => allWords(each, at ? `${at}.${key}` : key)));
}

const partsOf = (words: string) => (words.match(/<\d>|\]\(\w+\)/g) ?? []).sort();
const unpaired = (words: string) => words.replace(/\*\*[^*]+\*\*|\[[^\]]+\]\(\w+\)/g, '').match(/[*[\]]/g);

describe.each(Object.entries(TRANSLATIONS))('the text in %s', (language, translation) => {
	const english = allWords(en);
	const translated = allWords(translation);

	test('has the same names, amounts and links in it as the English', () => {
		const parts = (words: Words) => Object.fromEntries(Object.entries(words).filter(([at]) => !at.startsWith('starter.')).map(([at, each]) => [at, partsOf(each)]));
		expect(parts(translated)).toEqual(parts(english));
	});

	test('has no text left in English', () => {
		const same = Object.keys(translated).filter((at) => translated[at] === english[at]);
		expect(same).toEqual(SAME[language as keyof typeof TRANSLATIONS]);
	});

	test('closes every mark it opens', () => {
		expect(Object.entries(translated).filter(([, words]) => unpaired(words))).toEqual([]);
	});
});

test.each<[string[], Language]>([
	[['es-MX', 'en-US'], 'es'],
	[['en-US', 'es-US'], 'en'],
	[['de-CH', 'es'], 'es'],
	[['', 'es-ES'], 'es'],
	[['en', 'es-ES'], 'en'],
	[['ja-JP'], 'en'],
	[['toString'], 'en'],
	[[], 'en'],
])('someone who reads %j sees the app in %s', (wanted, language) => {
	expect(pickLanguage(wanted)).toBe(language);
});
