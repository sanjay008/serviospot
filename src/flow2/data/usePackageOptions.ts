import { usePackageText } from '@/localization/usePackageText';
import { API_ENABLED, useGetAppOptionsQuery } from '@/api';
import { currentLanguage } from '@/localization/i18n';
import { useAppOptions } from './appOptions';
import { packageCategories, packageChoices, packageGroup } from './packages';

export function usePackageOptions({ refreshCategories = false } = {}) {
  const lang = currentLanguage();
  const translate = usePackageText();
  const lists = useAppOptions();
  const optionsQuery = useGetAppOptionsQuery(lang, {
    skip: !API_ENABLED,
    refetchOnMountOrArgChange: refreshCategories,
  });
  const categories = packageCategories(lists.onboardingSections, translate);
  const capabilities = packageChoices(optionsQuery.currentData?.capabilities, lang);
  const diet = packageChoices(optionsQuery.currentData?.dietary_options, lang);
  const categoryFor = (code: string) => {
    const group = packageGroup(code);
    return categories.find(item => item.code === group?.code);
  };
  const labels = (choices: { code: string; label: string }[], code: string) =>
    choices.find(item => item.code === code)?.label ?? code.replaceAll('_', ' ');
  return { optionsQuery, categories, categoryFor, capabilities, diet, labels };
}
