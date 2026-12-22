/** The languages the app is in, by code, each with its own name for itself. */
export const LANGUAGES = { en: 'English', es: 'Español' } as const;
export type Language = keyof typeof LANGUAGES;

const CHOICE = 'budgettree:language';

/** The first language someone wants that the app is in, or English when there is none. */
export function pickLanguage(wanted: readonly string[]): Language {
	const codes = wanted.map((each) => each.split('-')[0] ?? '');
	return codes.find((code): code is Language => Object.hasOwn(LANGUAGES, code)) ?? 'en';
}

function readLanguage(): Language {
	// The commands and the tests run outside a page, and they are in English.
	if (typeof document === 'undefined') return 'en';
	return pickLanguage([localStorage.getItem(CHOICE) ?? '', ...navigator.languages]);
}

/** The language the app is in on this device. */
export const LANGUAGE = readLanguage();

/** Remembers the language on this device, and opens the app again in it. */
export function chooseLanguage(language: Language) {
	localStorage.setItem(CHOICE, language);
	location.reload();
}
