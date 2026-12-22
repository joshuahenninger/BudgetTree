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

/** English, with dates in the order this device's country uses. The app's own text is English. */
export const ENGLISH = COUNTRY ? `en-${COUNTRY}` : 'en';
