import { API_ENABLED, useGetAppOptionsQuery, useGetCategoriesQuery } from '@/api';
import { currentLanguage } from '@/localization/i18n';
import { packageChoices } from './packages';

export function usePackageOptions({ refreshCategories = false } = {}) {
  const lang = currentLanguage();
  const categoriesQuery = useGetCategoriesQuery(undefined, {
    skip: !API_ENABLED,
    refetchOnMountOrArgChange: refreshCategories,
  });
  const optionsQuery = useGetAppOptionsQuery(lang, { skip: !API_ENABLED });
  const categories = packageChoices(categoriesQuery.data, lang, true);
  const capabilities = packageChoices(optionsQuery.currentData?.capabilities, lang);
  const diet = packageChoices(optionsQuery.currentData?.dietary_options, lang);
  const labels = (choices: typeof categories, code: string) => choices.find(item => item.code === code)?.label ?? code.replaceAll('_', ' ');
  return { categoriesQuery, optionsQuery, categories, capabilities, diet, labels };
}
