import { fillIn, messagesFor, showDate, type Messages } from 'bellwerk';
import { createContext, useContext } from 'react';
import { de } from './texts/de';
import { en, type Text } from './texts/en';
import { fr } from './texts/fr';
import { it } from './texts/it';

export const languages: Record<string, { label: string; text: Text }> = { en: { label: 'English', text: en }, de: { label: 'Deutsch', text: de }, fr: { label: 'Français', text: fr }, it: { label: 'Italiano', text: it } };
export interface I18n {
  language: string;
  t: Text;
  m: Messages;
  /** Fills in a text. "one clash|{n} clashes" holds the text for one and the text for any other number. */
  f: (text: string, values: Record<string, unknown>) => string;
  /** A date as people write it. */
  d: (date: string) => string;
}
export const makeI18n = (language: string): I18n => {
  const key = languages[language] ? language : 'en';
  return { language: key, t: languages[key]!.text, m: messagesFor(key), f: (text, values) => fillIn(text.includes('|') ? text.split('|')[values.n === 1 ? 0 : 1]! : text, values), d: (date) => showDate(date, key) };
};
export const I18nContext = createContext<I18n>(makeI18n('en'));
export const useI18n = (): I18n => useContext(I18nContext);
