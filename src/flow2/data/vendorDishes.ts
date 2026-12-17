import type { Lang } from './types';

export type DishItem = { name: string; enabled: boolean };
export type DishGroup = { type_code: string; items: DishItem[]; option_codes: string[] };
type Label = { en: string; nl: string; ar?: string };
export type DishType = {
  code: string;
  label: Label;
  description: Label;
  options: { code: string; label: Label }[];
};

const records = (value: unknown): Record<string, unknown>[] => Array.isArray(value)
  ? value.filter((row) => row && typeof row === 'object' && !Array.isArray(row))
  : [];

function labels(row: Record<string, unknown>, key: string, fallback = ''): Label {
  const en = String(row[`${key}_en`] || row[key] || fallback);
  return { en, nl: String(row[`${key}_nl`] || en), ar: String(row[`${key}_ar`] || en) };
}

export const isEnabled = (value: unknown) => value === true || value === 1 || value === '1';

function setupRows(value: unknown) {
  const seen = new Set<string>();
  return records(value)
    .filter((row) => row.is_active == null || isEnabled(row.is_active))
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
    .flatMap((row) => {
      const code = typeof row.code === 'string' ? row.code.trim() : '';
      if (!code || seen.has(code)) return [];
      seen.add(code);
      return [{ code, label: labels(row, 'label', code), row }];
    });
}

export function dishSetup(value: unknown): DishType[] {
  return setupRows(value).map(({ code, label, row }) => ({
    code, label, description: labels(row, 'description'),
    options: setupRows(row.options).map((option) => ({ code: option.code, label: option.label })),
  }));
}

export function readDishGroups(value: unknown): DishGroup[] {
  return records(value).flatMap((group) => {
    if (typeof group.type_code !== 'string') return [];
    const items = records(group.items).flatMap(({ name, enabled }) =>
      typeof name === 'string' && name.trim() ? [{ name: name.trim(), enabled: isEnabled(enabled) }] : []);
    const option_codes = Array.isArray(group.option_codes)
      ? group.option_codes.filter((code): code is string => typeof code === 'string') : [];
    return [{ type_code: group.type_code, items, option_codes }];
  });
}

export function dishNameError(items: DishItem[], index: number) {
  const name = items[index].name.trim();
  if (!name) return 'Enter a name.';
  if (items.slice(0, index).some((item) => item.name.trim().toLowerCase() === name.toLowerCase())) {
    return 'This name is already in the list.';
  }
  return '';
}

export const enabledItems = (group: DishGroup) => group.items.filter((item) => item.enabled);

export function hasFood(cuisines: string[], custom: string[]) {
  return [...cuisines, ...custom].some((name) => name.trim().length > 0);
}

export type WizardPage = number | 'dishes';
export function wizardPages(food: boolean): WizardPage[] {
  return food ? [0, 1, 'dishes', 2, 3, 4] : [0, 1, 2, 3, 4];
}

export function resumePage(completed: number[], food: boolean, dishesCompleted: unknown): WizardPage {
  if (!completed.includes(1)) return 0;
  if (!completed.includes(2)) return 1;
  if (food && !isEnabled(dishesCompleted)) return 'dishes';
  return !completed.includes(3) ? 2 : !completed.includes(4) ? 3 : 4;
}

export const dishLabel = (label: Label, lang: Lang) => label[lang] || label.en || label.nl;

export function menuRequest(groups: DishGroup[], lang: Lang) {
  return { step: 2, section: 'dishes_drinks' as const, lang, dish_groups: groups };
}

export function confirmedMenu(saved: Record<string, unknown>) {
  if (Number(saved.step_completed) !== 2 || !isEnabled(saved.dishes_completed) || !Array.isArray(saved.dish_groups)) return null;
  return readDishGroups(saved.dish_groups);
}

export function upsertDishGroup(groups: DishGroup[], group: DishGroup) {
  const index = groups.findIndex((item) => item.type_code === group.type_code);
  return index === -1 ? [...groups, group] : groups.map((item, i) => i === index ? group : item);
}
