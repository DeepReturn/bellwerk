import { fillIn, messagesFor, type Messages } from 'bellwerk';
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
  f: (text: string, values: Record<string, unknown>) => string;
}
export const makeI18n = (language: string): I18n => {
  const key = languages[language] ? language : 'en';
  return { language: key, t: languages[key]!.text, m: messagesFor(key), f: fillIn };
};
export const I18nContext = createContext<I18n>(makeI18n('en'));
export const useI18n = (): I18n => useContext(I18nContext);
