import { LANGUAGE, LANGUAGES, type Language, chooseLanguage } from './language.ts';
import { text } from './text.ts';

/** Changes the app's language on this device. */
export function LanguageSelect() {
	return (
		<select name="language" aria-label={text.language} value={LANGUAGE} onChange={(event) => chooseLanguage(event.currentTarget.value as Language)}>
			{Object.entries(LANGUAGES).map(([code, name]) => (
				<option key={code} value={code} lang={code}>
					{name}
				</option>
			))}
		</select>
	);
}
