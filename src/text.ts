import { LANGUAGE } from './language.ts';
import { en } from './text/en.ts';
import { es } from './text/es.ts';

/** Every word the app shows, in this device's language. */
export const text = { en, es }[LANGUAGE];
