import type { Lang, OnboardingDraft } from './types';

export type DishItem = { name: string; enabled: boolean; draftName?: string };
export type DishGroup = { type_code: string; items: DishItem[]; option_codes: string[] };
type Label = { en: string; nl: string; ar?: string };
export type DishType = {
  code: string;
  label: Label;
  description: Label;
  options: { code: string; label: Label }[];
};

const listOf = (value: unknown): unknown[] => Array.isArray(value)
  ? value
  : value && typeof value === 'object' ? Object.values(value) : [];

const records = (value: unknown): Record<string, unknown>[] => listOf(value)
  .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row));

function labels(row: Record<string, unknown>, key: string, fallback = ''): Label {
  const en = String(row[`${key}_en`] || row[key] || fallback);
  return { en, nl: String(row[`${key}_nl`] || en), ar: String(row[`${key}_ar`] || en) };
}

export const isEnabled = (value: unknown) => value === true || value === 1 || value === '1' || value === 'true';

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
    const option_codes = listOf(group.option_codes).filter((code): code is string => typeof code === 'string');
    return [{ type_code: group.type_code, items, option_codes }];
  });
}

export function menuSnapshot(groups: DishGroup[]): DishGroup[] {
  return groups.map((group) => ({
    type_code: group.type_code,
    items: group.items
      .filter((item) => item.draftName === undefined && item.name.trim())
      .map((item) => ({ name: item.name.trim(), enabled: Boolean(item.enabled) })),
    option_codes: [...group.option_codes],
  }));
}

export function menuRecord(reply: Record<string, unknown>) {
  const source = reply.onboarding ?? reply.vendor_onboarding;
  const nested = source && typeof source === 'object' && !Array.isArray(source) ? source as Record<string, unknown> : undefined;
  if (!nested) return reply;
  const score = (record: Record<string, unknown>) =>
    (isEnabled(record.dishes_completed) ? 2 : 0)
    + (record.dish_groups != null ? 1 : 0)
    + (record.step_completed != null ? 1 : 0);
  return score(reply) > score(nested) ? { ...nested, ...reply } : nested;
}

export function dishNameError(items: DishItem[], index: number) {
  const { draftName } = items[index];
  if (draftName !== undefined) return 'Confirm or cancel the item before continuing.';
  const name = items[index].name.trim();
  if (!name) return 'Enter a name.';
  if (items.slice(0, index).some((item) => item.name.trim().toLowerCase() === name.toLowerCase())) {
    return 'This name is already in the list.';
  }
  return '';
}

export function draftNameError(items: DishItem[], index: number) {
  const others = items.filter((_, i) => i !== index);
  return dishNameError([...others, { name: items[index].draftName ?? '', enabled: true }], others.length);
}

export const enabledItems = (group: DishGroup) => group.items.filter((item) => item.enabled && item.name.trim());

export function hasFood(cuisines: string[], custom: string[]) {
  return [...cuisines, ...custom].some((name) => name.trim().length > 0);
}

export function toggleSection(selected: string[], code: string) {
  return selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code];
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

type OfferingSelection = Pick<OnboardingDraft,
  'cuisines' | 'customCuisines' | 'drinkOfferings' | 'serviceOfferings' | 'rentalItems'>;

export function offeringRequest(selection: OfferingSelection, regions: string[]) {
  return {
    step: 2 as const,
    cuisine_regions: regions,
    cuisines: selection.cuisines,
    custom_cuisines: selection.customCuisines,
    drink_offerings: selection.drinkOfferings,
    service_offerings: selection.serviceOfferings,
    rental_items: selection.rentalItems,
  };
}

export function menuRequest(groups: DishGroup[], lang: Lang, offerings?: ReturnType<typeof offeringRequest>) {
  return { ...offerings, step: 2 as const, section: 'dishes_drinks' as const, lang, dish_groups: groups };
}

function requiresOfferingFields(failure: unknown) {
  if (!failure || typeof failure !== 'object') return false;
  const { status, errors, message } = failure as { status?: number; errors?: Record<string, string>; message?: string };
  if (status !== 400 && status !== 422 && status !== 200) return false;
  const keys = Object.keys(errors ?? {});
  if (keys.length) return keys.every((key) => /^(vendor_)?offerings?$/i.test(key));
  return /(?:choose|select|provide) at least one offering/i.test(message ?? '');
}

type OnboardingWrite = ReturnType<typeof offeringRequest> | ReturnType<typeof menuRequest>;

export async function saveMenu<T>(
  groups: DishGroup[], lang: Lang, offerings: ReturnType<typeof offeringRequest>,
  send: (request: OnboardingWrite) => Promise<T>,
): Promise<T> {
  const snapshot = menuSnapshot(groups);
  // The menu endpoint normally uses the previously saved cuisines.
  try {
    return await send(menuRequest(snapshot, lang));
  } catch (failure) {
    // Retry only an explicit step 2 validation rejection, never an ambiguous write.
    // Save offerings as ordinary step 2 first. Mixing cuisine fields into the
    // dishes subsection can make production treat the write as a normal step 2.
    if (!requiresOfferingFields(failure) || !hasFood(offerings.cuisines, offerings.custom_cuisines)) throw failure;
    await send(offerings);
    return send(menuRequest(snapshot, lang));
  }
}

export function confirmedMenu(saved: Record<string, unknown>) {
  if (Number(saved.step_completed) !== 2 || !isEnabled(saved.dishes_completed) || saved.dish_groups == null || typeof saved.dish_groups !== 'object') return null;
  return readDishGroups(saved.dish_groups);
}

// The backend can reorder groups and options. Compare the submitted content,
// ignoring server-only fields such as enabled_count and any UI draft properties.
function menuSignature(groups: DishGroup[]) {
  return groups.map((group) => JSON.stringify([
    group.type_code,
    group.items.map(({ name, enabled }) => JSON.stringify([name.trim(), enabled])).sort(),
    [...group.option_codes].sort(),
  ])).sort().join('\n');
}

export function menuStatus(record: Record<string, unknown>, expected: DishGroup[]) {
  if (!isEnabled(record.dishes_completed)) {
    return record.dishes_completed == null ? 'missing-flag' : 'not-saved';
  }
  if (record.dish_groups == null || typeof record.dish_groups !== 'object') return 'missing-groups';
  const rawGroups = listOf(record.dish_groups);
  const groups = readDishGroups(record.dish_groups);
  if (groups.length !== rawGroups.length || menuSignature(groups) !== menuSignature(expected)) return 'different-menu';
  return 'matched';
}

export async function verifyMenuSave(
  reply: Record<string, unknown>,
  expected: DishGroup[],
  reload: () => Promise<Record<string, unknown>>,
) {
  const status = menuStatus(reply, expected);
  if (status === 'matched') {
    return { groups: readDishGroups(reply.dish_groups), status };
  }
  // getVendorOnboarding describes saved state, not a step completion event.
  const stored = await reload();
  const storedStatus = menuStatus(stored, expected);
  return {
    groups: storedStatus === 'matched' ? readDishGroups(stored.dish_groups) : null,
    status: `${status}/${storedStatus}`,
  };
}

export function upsertDishGroup(groups: DishGroup[], group: DishGroup) {
  const index = groups.findIndex((item) => item.type_code === group.type_code);
  return index === -1 ? [...groups, group] : groups.map((item, i) => i === index ? group : item);
}
