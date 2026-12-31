import type { ApiRecord } from '@/api/types';
import { emptyCounts } from '@/flow2/data/options';
import type { DishCounts } from '@/flow2/data/types';
import { enabledItems, profileDishGroups } from '@/flow2/data/vendorDishes';

export const DEFAULT_DISH_COUNT_MAX = 50;

const COUNT_KEYS = Object.keys(emptyCounts()) as (keyof DishCounts)[];

const GROUP_TO_COUNT: Record<string, keyof DishCounts> = {
  main: 'base',
  base: 'base',
  chicken: 'chicken',
  pork: 'pork',
  beef: 'beef',
  fish: 'fish',
  shrimp: 'shrimp',
  vegetable: 'veg_non_veg',
  veg_non_veg: 'veg_non_veg',
  vegetarian: 'veg',
  veg: 'veg',
  extraveg: 'extraVeg',
  extra_veg: 'extraVeg',
  extraVeg: 'extraVeg',
  starter: 'starter',
  starters: 'starter',
  dessert: 'dessert',
  desserts: 'dessert',
};

function sourceOf(provider: ApiRecord | null | undefined): ApiRecord {
  if (!provider) return {};
  const nested = provider.provider ?? provider.vendor ?? provider.details;
  return nested && typeof nested === 'object' && !Array.isArray(nested) ? nested as ApiRecord : provider;
}

function asCount(value: unknown) {
  const next = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  if (!Number.isFinite(next) || next < 0) return undefined;
  return Math.floor(next);
}

function countKeyOf(value: unknown): keyof DishCounts | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const raw = value.trim();
  if ((COUNT_KEYS as string[]).includes(raw)) return raw as keyof DishCounts;
  return GROUP_TO_COUNT[raw] ?? GROUP_TO_COUNT[raw.toLowerCase()];
}

function limitsFromObject(value: unknown): Partial<DishCounts> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const limits: Partial<DishCounts> = {};
  let found = false;
  for (const [key, raw] of Object.entries(record)) {
    const countKey = countKeyOf(key);
    const max = asCount(raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>).max_qty ?? (raw as Record<string, unknown>).max ?? (raw as Record<string, unknown>).limit
      : raw);
    if (!countKey || max == null) continue;
    limits[countKey] = max;
    found = true;
  }
  return found ? limits : null;
}

function limitsFromList(value: unknown): Partial<DishCounts> | null {
  if (!Array.isArray(value)) return null;
  const limits: Partial<DishCounts> = {};
  let found = false;
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const record = row as Record<string, unknown>;
    const countKey = countKeyOf(record.code ?? record.key ?? record.type_code ?? record.value);
    const max = asCount(record.max_qty ?? record.max ?? record.limit ?? record.enabled_count ?? record.count);
    if (!countKey || max == null) continue;
    limits[countKey] = max;
    found = true;
  }
  return found ? limits : null;
}

function explicitLimitsOf(source: ApiRecord): Partial<DishCounts> | null {
  const offer = source.offer_options && typeof source.offer_options === 'object' && !Array.isArray(source.offer_options)
    ? source.offer_options as ApiRecord
    : null;
  return limitsFromObject(source.dish_count_limits)
    ?? limitsFromObject(source.max_dish_counts)
    ?? limitsFromObject(source.dish_count_max)
    ?? limitsFromObject(source.max_counts)
    ?? limitsFromList(source.dish_count_limits)
    ?? limitsFromList(source.max_dish_counts)
    ?? (offer ? limitsFromObject(offer.dish_count_limits) ?? limitsFromList(offer.dish_count_limits) : null);
}

function limitsFromDishGroups(source: ApiRecord): Partial<DishCounts> | null {
  const groups = profileDishGroups(source);
  if (!groups.length) return null;
  const limits: Partial<DishCounts> = {};
  for (const group of groups) {
    const countKey = countKeyOf(group.type_code);
    if (!countKey) continue;
    limits[countKey] = (limits[countKey] ?? 0) + enabledItems(group).length;
  }
  return Object.keys(limits).length ? limits : null;
}

export function dishCountLimitsOf(provider: ApiRecord | null | undefined): Partial<DishCounts> | null {
  const source = sourceOf(provider);
  const explicit = explicitLimitsOf(source) ?? explicitLimitsOf(provider ?? {});
  if (explicit) {
    const complete = emptyCounts();
    for (const key of COUNT_KEYS) complete[key] = explicit[key] ?? 0;
    return complete;
  }
  return limitsFromDishGroups(source) ?? (provider ? limitsFromDishGroups(provider) : null);
}

export function dishCountMax(limits: Partial<DishCounts> | null | undefined, key: keyof DishCounts) {
  const max = limits?.[key];
  return max == null ? DEFAULT_DISH_COUNT_MAX : max;
}

export function clampDishCounts(counts: DishCounts, limits: Partial<DishCounts> | null | undefined): DishCounts {
  if (!limits) return counts;
  const next = { ...counts };
  for (const key of COUNT_KEYS) {
    const max = limits[key];
    if (max != null && next[key] > max) next[key] = max;
  }
  return next;
}
