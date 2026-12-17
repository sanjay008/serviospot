import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { resolveLanguage } from './i18n';
import { phrase } from './phrase';

/** Also works on the splash screen, before the app state provider mounts. */
export function useUiText() {
  const { i18n } = useTranslation();
  const lang = resolveLanguage(i18n.language);
  return useCallback((text: string, values?: Record<string, string | number>) => {
    const translated = phrase(text, lang);
    if (!values) return translated;
    return translated.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token));
  }, [lang]);
}
