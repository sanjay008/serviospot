import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { publicApi } from '@/api/publicApi';
import { resolveLanguage } from './i18n';
import { packageText } from './packageText';

export function usePackageText() {
  const { i18n } = useTranslation();
  const lang = resolveLanguage(i18n.language);
  // AppOptionsProvider owns the subscription. Never reuse another language's response.
  const { translations } = publicApi.endpoints.getAppOptions.useQueryState(lang, {
    selectFromResult: ({ currentData }) => ({ translations: currentData?.translations }),
  });
  return useCallback((key: string, values?: Record<string, string | number>) =>
    packageText(translations, lang, key, values), [translations, lang]);
}
