import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';

import { API_ENABLED, useGetAppOptionsQuery } from '@/api';
import {
  CAPABILITIES,
  COUNT_FIELDS,
  CUISINES,
  CUISINE_STYLES,
  DRINK_TYPES,
  FORMATS,
  FULFILMENTS,
  OCCASIONS,
  SETTINGS,
  TASKS,
  VEGETARIANS,
  VENUE_TYPES,
  WARE,
  YES_NO,
  b,
} from '@/flow2/data/options';
import type { DishCounts, Lang, TaskKey } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';

export type AppChoice = { value: string; label: { nl: string; en: string; ar?: string }; meta?: Record<string, string> };
export type CountChoice = { key: keyof DishCounts; label: AppChoice['label']; animal: boolean };
export type TaskChoice = { key: TaskKey; label: AppChoice['label'] };

export type AppOptionLists = {
  cuisines: AppChoice[];
  cuisineStyles: AppChoice[];
  occasions: AppChoice[];
  venueTypes: AppChoice[];
  settings: AppChoice[];
  vegetarians: AppChoice[];
  formats: AppChoice[];
  fulfilments: AppChoice[];
  vendorFulfilments: AppChoice[];
  ware: AppChoice[];
  drinkTypes: AppChoice[];
  yesNo: AppChoice[];
  counts: CountChoice[];
  tasks: TaskChoice[];
  providerTypes: AppChoice[];
  capabilities: AppChoice[];
  plans: AppChoice[];
  leadAvailability: AppChoice[];
  proposalAvailability: AppChoice[];
  offeringCategories: AppChoice[];
  snacks: AppChoice[];
  reviewFields: AppChoice[];
  languages: AppChoice[];
};

const ANIMAL = new Set(['chicken', 'pork', 'beef', 'fish', 'shrimp']);
const DISH_KEYS = new Set<string>(COUNT_FIELDS.map((field) => field.key));
const TASK_KEYS = new Set<string>(TASKS.map((task) => task.key));
const LANG_KEYS = new Set<Lang>(['en', 'nl', 'ar']);

const choice = (value: string, nl: string, en: string): AppChoice => ({ value, label: b(nl, en) });

function fromStatic(list: { value: string; label: { nl: string; en: string } }[]): AppChoice[] {
  return list.map((item) => ({ value: item.value, label: item.label }));
}

const fallbackLists = (): AppOptionLists => ({
  cuisines: fromStatic(CUISINES),
  cuisineStyles: fromStatic(CUISINE_STYLES),
  occasions: fromStatic(OCCASIONS),
  venueTypes: fromStatic(VENUE_TYPES),
  settings: fromStatic(SETTINGS),
  vegetarians: VEGETARIANS.map((item) => ({
    value: item.value,
    label: item.label,
    meta: item.value === 'no'
      ? { summary_nl: 'Niet vegetarisch', summary_en: 'Not vegetarian' }
      : item.value === 'full'
        ? { summary_nl: 'Volledig vegetarisch', summary_en: 'Fully vegetarian' }
        : { summary_nl: 'Gemixt vegetarisch', summary_en: 'Mixed vegetarian' },
  })),
  formats: fromStatic(FORMATS),
  fulfilments: fromStatic(FULFILMENTS),
  vendorFulfilments: [choice('delivery', 'Bezorgen', 'Delivery'), choice('pickup', 'Ophalen', 'Pickup'), choice('onsite', 'Op locatie', 'On-site')],
  ware: fromStatic(WARE),
  drinkTypes: fromStatic(DRINK_TYPES),
  yesNo: fromStatic(YES_NO),
  counts: COUNT_FIELDS.map((field) => ({ key: field.key, label: field.label, animal: field.animal })),
  tasks: TASKS.map((task) => ({ key: task.key, label: task.label })),
  providerTypes: [choice('private', 'Particulier', 'Private'), choice('business', 'Bedrijf', 'Business')],
  capabilities: fromStatic(CAPABILITIES),
  plans: [choice('free', 'Free', 'Free'), choice('gold', 'Gold', 'Gold'), choice('platinum', 'Platinum', 'Platinum')],
  leadAvailability: [
    choice('available', 'Beschikbaar', 'Available'),
    choice('partial', 'Deels beschikbaar', 'Partly available'),
    choice('maybe', 'Nog nakijken', 'Need to check'),
    choice('unavailable', 'Niet beschikbaar', 'Unavailable'),
  ],
  proposalAvailability: [
    choice('full', 'Volledig', 'Full'),
    choice('partial', 'Gedeeltelijk', 'Partial'),
    choice('conditional', 'Onder voorbehoud', 'Conditional'),
    choice('none', 'Niet beschikbaar', 'Unavailable'),
  ],
  offeringCategories: [
    choice('food', 'Food', 'Food'),
    choice('drinks', 'Drinks', 'Drinks'),
    choice('dessert', 'Dessert', 'Dessert'),
    choice('desserts', 'Dessert', 'Dessert'),
    choice('staff', 'Staff', 'Staff'),
    choice('gear', 'Equipment', 'Equipment'),
    choice('equipment', 'Equipment', 'Equipment'),
    choice('vegetarian', 'Vegetarian', 'Vegetarian'),
    choice('vegan', 'Vegan', 'Vegan'),
    choice('halal', 'Halal', 'Halal'),
    choice('warm', 'Warm dishes', 'Warm dishes'),
    choice('other', 'Other', 'Other'),
  ],
  snacks: [],
  reviewFields: [
    choice('overall', 'Overall', 'Overall'),
    choice('food', 'Food', 'Food'),
    choice('communication', 'Communication', 'Communication'),
    choice('reliability', 'Reliability', 'Reliability'),
    choice('value', 'Value', 'Value'),
    choice('service', 'Service', 'Service'),
  ],
  languages: [choice('en', 'English', 'English'), choice('nl', 'Dutch', 'Dutch'), choice('ar', 'Arabic', 'Arabic')],
});

let liveLists = fallbackLists();

type RawItem = {
  code?: unknown;
  label?: unknown;
  label_nl?: unknown;
  label_en?: unknown;
  label_ar?: unknown;
  is_active?: unknown;
  sort_order?: unknown;
  meta?: unknown;
};

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function groupItems(data: unknown, group: string): RawItem[] {
  if (!data || typeof data !== 'object') return [];
  const options = (data as { options?: unknown }).options;
  if (!options || typeof options !== 'object') return [];
  const list = (options as Record<string, unknown>)[group];
  return Array.isArray(list) ? list.filter((item): item is RawItem => !!item && typeof item === 'object') : [];
}

function choices(data: unknown, group: string, fallback: AppChoice[]): AppChoice[] {
  const rows = groupItems(data, group)
    .filter((item) => item.is_active !== false && item.is_active !== 0 && item.is_active !== '0')
    .map((item) => {
      const meta = item.meta && typeof item.meta === 'object' && !Array.isArray(item.meta) ? item.meta as Record<string, unknown> : {};
      return {
        code: text(item.code),
        nl: text(item.label_nl),
        en: text(item.label_en) || text(item.label),
        ar: text(item.label_ar),
        sort: Number(item.sort_order) || 0,
        meta: Object.fromEntries(Object.entries(meta).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
      };
    })
    .filter((item) => item.code)
    .sort((a, b) => a.sort - b.sort);
  if (!rows.length) return fallback;
  return rows.map((item) => ({
    value: item.code,
    label: { nl: item.nl || item.en || item.code, en: item.en || item.nl || item.code, ...(item.ar ? { ar: item.ar } : {}) },
    ...(Object.keys(item.meta).length ? { meta: item.meta } : {}),
  }));
}

export function mergeAppOptions(data: unknown): AppOptionLists {
  const fallback = fallbackLists();
  const counts = choices(data, 'dish_counts', []).flatMap((item) => {
    if (!DISH_KEYS.has(item.value)) return [];
    const animal = item.meta?.animal === '1' || item.meta?.animal === 'true' || ANIMAL.has(item.value);
    return [{ key: item.value as keyof DishCounts, label: item.label, animal }];
  });
  const tasks = choices(data, 'staff_tasks', []).flatMap((item) => (
    TASK_KEYS.has(item.value) ? [{ key: item.value as TaskKey, label: item.label }] : []
  ));
  const languages = choices(data, 'app_languages', []).filter((item) => LANG_KEYS.has(item.value as Lang));
  return {
    cuisines: choices(data, 'cuisines', fallback.cuisines),
    cuisineStyles: choices(data, 'cuisine_styles', fallback.cuisineStyles),
    occasions: choices(data, 'occasions', fallback.occasions),
    venueTypes: choices(data, 'event_locations', fallback.venueTypes),
    settings: choices(data, 'indoor_outdoor', fallback.settings),
    vegetarians: choices(data, 'vegetarian', fallback.vegetarians),
    formats: choices(data, 'serving_formats', fallback.formats),
    fulfilments: choices(data, 'delivery_pickup', fallback.fulfilments),
    vendorFulfilments: choices(data, 'fulfilments', fallback.vendorFulfilments),
    ware: choices(data, 'tableware', fallback.ware),
    drinkTypes: choices(data, 'drink_types', fallback.drinkTypes),
    yesNo: choices(data, 'yes_no', fallback.yesNo),
    counts: counts.length ? counts : fallback.counts,
    tasks: tasks.length ? tasks : fallback.tasks,
    providerTypes: choices(data, 'provider_types', fallback.providerTypes),
    capabilities: choices(data, 'capabilities', fallback.capabilities),
    plans: choices(data, 'plans', fallback.plans),
    leadAvailability: choices(data, 'lead_availability', fallback.leadAvailability),
    proposalAvailability: choices(data, 'proposal_availability', fallback.proposalAvailability),
    offeringCategories: choices(data, 'offering_categories', fallback.offeringCategories),
    snacks: choices(data, 'snacks', fallback.snacks),
    reviewFields: choices(data, 'review_fields', fallback.reviewFields),
    languages: languages.length ? languages : fallback.languages,
  };
}

export function currentAppOptions() {
  return liveLists;
}

const AppOptionsContext = createContext<AppOptionLists>(liveLists);

export function AppOptionsProvider({ children }: { children: ReactNode }) {
  const { lang } = useApp();
  const query = useGetAppOptionsQuery(lang, { skip: !API_ENABLED });
  const lists = useMemo(() => mergeAppOptions(query.data), [query.data]);
  liveLists = lists;
  return createElement(AppOptionsContext.Provider, { value: lists }, children);
}

export function useAppOptions() {
  return useContext(AppOptionsContext);
}
