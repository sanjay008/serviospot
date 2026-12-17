import AsyncStorage from '@react-native-async-storage/async-storage';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { Platform } from 'react-native';

import type { Lang } from '@/flow2/data/types';

export type LanguageOption = {
  id: number;
  language_name: string;
  language_shortname: string;
};

const i18n = createInstance();
const LANGUAGE_STORAGE_KEY = 'userLanguage';
const DROPDOWN_EXCLUDED = new Set<string>();

export const DEFAULT_LANGUAGE = 'nl';

export function resolveLanguage(value?: string | null): Lang {
  return value === 'en' || value === 'ar' || value === 'nl' ? value : DEFAULT_LANGUAGE;
}

export const currentLanguage = () => resolveLanguage(i18n.language);
export const currentLocale = () => ({ nl: 'nl-NL', en: 'en-GB', ar: 'ar' })[currentLanguage()];

const FALLBACK_LANGUAGES: LanguageOption[] = [
  { id: 1, language_name: 'English', language_shortname: 'en' },
  { id: 2, language_name: 'Nederlands', language_shortname: 'nl' },
  { id: 3, language_name: 'العربية', language_shortname: 'ar' },
];

export const getSelectableLanguages = (): LanguageOption[] =>
  FALLBACK_LANGUAGES.filter((item) => !DROPDOWN_EXCLUDED.has(item.language_shortname.trim().toLowerCase()));

const canUseStorage = () => Platform.OS !== 'web' || typeof window !== 'undefined';

export async function changeAppLanguage(language: Lang) {
  await i18n.changeLanguage(language);
  if (canUseStorage()) await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, language);
}

const ready = i18n.use(initReactI18next).init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  resources: {},
  interpolation: { escapeValue: false },
});

export async function initI18n() {
  await ready;
  const saved = canUseStorage() ? await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY).catch(() => null) : null;
  await i18n.changeLanguage(resolveLanguage(saved));
}

const initPromise = initI18n();
export const waitForI18n = () => initPromise;

export default i18n;
