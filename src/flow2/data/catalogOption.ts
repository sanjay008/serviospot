import { fieldErrorsOf } from '@/api/fieldErrors';
import { recordOf, textOf } from '@/api/mappers';
import type { AppChoice, AppOptionLists } from '@/flow2/data/appOptions';

export const CATALOG_GROUPS = ['drink_offerings', 'service_offerings', 'rental_items'] as const;
export type CatalogGroup = typeof CATALOG_GROUPS[number];

export function isCatalogGroup(value?: string): value is CatalogGroup {
  return CATALOG_GROUPS.includes(value as CatalogGroup);
}

export function catalogGroupOf(page?: string): CatalogGroup | undefined {
  if (page === 'drinks') return 'drink_offerings';
  if (page === 'service' || page === 'services') return 'service_offerings';
  if (page === 'rentals') return 'rental_items';
  return isCatalogGroup(page) ? page : undefined;
}

export function catalogLang(value?: string) {
  return value === 'en' || value === 'ar' || value === 'nl' ? value : 'nl';
}

export function catalogNameIssue(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) return 'short';
  if (trimmed.length > 80) return 'long';
  if (!/[\p{L}\p{N}]/u.test(trimmed)) return 'punctuation';
  return '';
}

export function catalogOptionOf(reply: unknown) {
  const option = recordOf(reply, 'option', 'catalog_option');
  const code = textOf(option, 'code')?.trim() ?? '';
  if (!code) return null;
  const label = textOf(option, 'label', 'label_nl', 'label_en')?.trim() || code;
  const duplicate = reply && typeof reply === 'object' && 'duplicate' in reply && (reply as { duplicate?: unknown }).duplicate === true;
  return { code, label, duplicate: Boolean(duplicate) };
}

export function catalogChoices(lists: AppOptionLists, group: CatalogGroup): AppChoice[] {
  if (group === 'drink_offerings') return lists.drinkOfferings;
  if (group === 'service_offerings') return lists.serviceOfferings;
  return lists.rentalItems;
}

export function catalogErrorOf(cause: unknown, fallback: string) {
  const fields = fieldErrorsOf(cause);
  if (fields.name) return fields.name;
  if (fields.group) return fields.group;
  if (cause && typeof cause === 'object' && 'errors' in cause && cause.errors && typeof cause.errors === 'object') {
    const errors = cause.errors as Record<string, unknown>;
    if (typeof errors.name === 'string' && errors.name.trim()) return errors.name.trim();
    if (typeof errors.group === 'string' && errors.group.trim()) return errors.group.trim();
  }
  if (cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()) {
    return cause.message.trim();
  }
  return fallback;
}
