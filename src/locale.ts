import { LANGUAGE } from './language.ts';

function readLocale(): Intl.Locale {
	try {
		return new Intl.Locale(navigator.language);
	} catch {
		return new Intl.Locale('en-US');
	}
}

const device = readLocale();

/** The language and country this device is set to, such as "de-CH". */
export const LOCALE = device.toString();

/** The country this device is set to, such as "CH", or the language's main one when the device names none. */
export const COUNTRY = device.maximize().region;

/** The app's language, with dates in the order this device's country uses. */
export const DATES = COUNTRY ? `${LANGUAGE}-${COUNTRY}` : LANGUAGE;
