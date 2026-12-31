import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ProviderFilters } from '@/api/types';
import type { AppChoice, CuisineRegion } from '@/flow2/data/appOptions';
import { b } from '@/flow2/data/options';

export const HOME_FILTER_KEY = 'serviospot.homeFilters';
export const DEFAULT_RADIUS_KM = 25;
export const RADIUS_CHOICES = [10, 25, 50, 100] as const;
export const DIET_CODES = ['vegan', 'vegetarian', 'halal'] as const;
export const PLAN_CODES = ['free', 'gold', 'platinum'] as const;

export type DietCode = (typeof DIET_CODES)[number];
export type PlanCode = (typeof PLAN_CODES)[number];

export type HomeFilter = {
  city: string;
  postcode: string;
  lat?: number;
  lng?: number;
  radiusKm: number;
  cuisineRegion: string;
  cuisine: string;
  drinks: string[];
  services: string[];
  rentals: string[];
  diets: DietCode[];
  maxPricePerPerson: string;
  plans: PlanCode[];
  minRating: number;
  favoritesOnly: boolean;
};

export type HomeFilterOptions = {
  cuisineRegions: CuisineRegion[];
  drinks: AppChoice[];
  services: AppChoice[];
  rentals: AppChoice[];
  diets: AppChoice[];
  plans: AppChoice[];
};

export const emptyHomeFilter = (): HomeFilter => ({
  city: '',
  postcode: '',
  radiusKm: DEFAULT_RADIUS_KM,
  cuisineRegion: '',
  cuisine: '',
  drinks: [],
  services: [],
  rentals: [],
  diets: [],
  maxPricePerPerson: '',
  plans: [],
  minRating: 0,
  favoritesOnly: false,
});

export const emptyHomeFilterOptions = (): HomeFilterOptions => ({
  cuisineRegions: [],
  drinks: [],
  services: [],
  rentals: [],
  diets: [],
  plans: [],
});

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function asRecord(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function sourceOf(data: unknown) {
  const root = asRecord(data);
  if (!root) return null;
  return asRecord(root.data) ?? root;
}

function rowsOf(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object') : [];
}

function choiceOf(item: Record<string, unknown>): AppChoice | null {
  if (item.is_active === false || item.is_active === 0 || item.is_active === '0') return null;
  const value = text(item.code) || text(item.value);
  if (!value) return null;
  const en = text(item.label_en) || text(item.label) || value.replace(/[_-]+/g, ' ');
  const nl = text(item.label_nl) || en;
  const ar = text(item.label_ar);
  const metaRaw = asRecord(item.meta);
  const meta = metaRaw
    ? Object.fromEntries(Object.entries(metaRaw).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : undefined;
  return {
    value,
    label: { nl, en, ...(ar ? { ar } : {}) },
    ...(meta && Object.keys(meta).length ? { meta } : {}),
  };
}

function choicesOf(rows: Record<string, unknown>[]) {
  return rows
    .map(choiceOf)
    .filter((item): item is AppChoice => !!item);
}

function optionRows(source: Record<string, unknown>, group: string) {
  const options = asRecord(source.options);
  return rowsOf(options?.[group] ?? source[group]);
}

/** Reads live getAppOptions lists. Missing groups stay empty. */
export function homeFilterOptionsFromApi(data: unknown): HomeFilterOptions {
  const source = sourceOf(data);
  if (!source) return emptyHomeFilterOptions();
  const hierarchy = rowsOf(source.cuisine_hierarchy);
  const cuisineRegions = (hierarchy.length ? hierarchy : optionRows(source, 'cuisine_regions')).flatMap((region) => {
    const base = choiceOf(region);
    if (!base) return [];
    const nested = rowsOf(region.cuisines);
    const children = nested.length
      ? choicesOf(nested)
      : choicesOf(optionRows(source, 'vendor_cuisines')).filter((item) => item.meta?.region === base.value);
    return [{ ...base, cuisines: children }];
  });
  const diets = choicesOf(optionRows(source, 'dietary_options').length ? optionRows(source, 'dietary_options') : rowsOf(source.dietary_options))
    .filter((item) => DIET_CODES.includes(item.value as DietCode));
  const plans = choicesOf(optionRows(source, 'plans')).filter((item) => PLAN_CODES.includes(item.value as PlanCode));
  return {
    cuisineRegions,
    drinks: choicesOf(optionRows(source, 'drink_offerings')),
    services: choicesOf(optionRows(source, 'service_offerings')),
    rentals: choicesOf(optionRows(source, 'rental_items')),
    diets,
    plans,
  };
}

function stringList(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
}

export function parseHomeFilter(value: unknown): HomeFilter {
  const next = emptyHomeFilter();
  const row = asRecord(value);
  if (!row) return next;
  const radius = Number(row.radiusKm);
  const rating = Number(row.minRating);
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  return {
    city: text(row.city),
    postcode: text(row.postcode).toUpperCase(),
    ...(Number.isFinite(lat) ? { lat } : {}),
    ...(Number.isFinite(lng) ? { lng } : {}),
    radiusKm: Number.isFinite(radius) && radius > 0 ? radius : DEFAULT_RADIUS_KM,
    cuisineRegion: text(row.cuisineRegion),
    cuisine: text(row.cuisine),
    drinks: stringList(row.drinks),
    services: stringList(row.services),
    rentals: stringList(row.rentals),
    diets: stringList(row.diets).filter((item): item is DietCode => DIET_CODES.includes(item as DietCode)),
    maxPricePerPerson: text(row.maxPricePerPerson).replace(/[^\d.]/g, ''),
    plans: stringList(row.plans).filter((item): item is PlanCode => PLAN_CODES.includes(item as PlanCode)),
    minRating: Number.isFinite(rating) && rating >= 1 && rating <= 5 ? rating : 0,
    favoritesOnly: row.favoritesOnly === true || row.favoritesOnly === 1 || row.favoritesOnly === '1',
  };
}

export async function loadHomeFilter(): Promise<HomeFilter> {
  try {
    const raw = await AsyncStorage.getItem(HOME_FILTER_KEY);
    return raw ? parseHomeFilter(JSON.parse(raw)) : emptyHomeFilter();
  } catch {
    return emptyHomeFilter();
  }
}

export async function saveHomeFilter(filter: HomeFilter) {
  await AsyncStorage.setItem(HOME_FILTER_KEY, JSON.stringify(parseHomeFilter(filter)));
}

export function homeFilterIsActive(filter: HomeFilter) {
  return Boolean(
    filter.city
    || filter.postcode
    || filter.cuisineRegion
    || filter.cuisine
    || filter.drinks.length
    || filter.services.length
    || filter.rentals.length
    || filter.diets.length
    || filter.maxPricePerPerson
    || filter.plans.length
    || filter.minRating
    || filter.favoritesOnly
    || (filter.lat != null && filter.lng != null)
    || filter.radiusKm !== DEFAULT_RADIUS_KM,
  );
}

export function toggleValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function sharedSearchBody(filter: HomeFilter, query: string, signedIn = false): ProviderFilters {
  const price = Number(filter.maxPricePerPerson);
  const hasPoint = filter.lat != null && filter.lng != null;
  return {
    ...(query.trim() ? { q: query.trim() } : {}),
    ...(filter.city ? { city: filter.city } : {}),
    ...(filter.postcode ? { postcode: filter.postcode } : {}),
    ...(hasPoint ? { lat: filter.lat, lng: filter.lng } : {}),
    ...(filter.city || filter.postcode || hasPoint ? { radius_km: filter.radiusKm || DEFAULT_RADIUS_KM } : {}),
    ...(filter.diets.length ? { dietary: filter.diets } : {}),
    ...(Number.isFinite(price) && price > 0 ? { max_price_per_person: price } : {}),
    ...(filter.plans.length ? { plans: filter.plans } : {}),
    ...(signedIn && filter.minRating ? { min_rating: filter.minRating } : {}),
  };
}

export function homeFilterSearchBody(filter: HomeFilter, query: string, signedIn = false): ProviderFilters {
  return {
    ...sharedSearchBody(filter, query, signedIn),
    ...(filter.cuisineRegion ? { cuisine_region: filter.cuisineRegion } : {}),
    ...(filter.cuisine ? { cuisine: filter.cuisine } : {}),
    ...(filter.drinks.length ? { drinks: filter.drinks } : {}),
    ...(filter.services.length ? { services: filter.services } : {}),
    ...(filter.rentals.length ? { rentals: filter.rentals } : {}),
  };
}

/** Cuisine, drinks, services and rentals match with OR. Other filters stay AND on every branch. */
export function homeFilterSearchBodies(filter: HomeFilter, query: string, signedIn = false): ProviderFilters[] {
  const base = sharedSearchBody(filter, query, signedIn);
  const groups: ProviderFilters[] = [];
  if (filter.cuisineRegion || filter.cuisine) {
    groups.push({
      ...base,
      ...(filter.cuisineRegion ? { cuisine_region: filter.cuisineRegion } : {}),
      ...(filter.cuisine ? { cuisine: filter.cuisine } : {}),
    });
  }
  if (filter.drinks.length) groups.push({ ...base, drinks: filter.drinks });
  if (filter.services.length) groups.push({ ...base, services: filter.services });
  if (filter.rentals.length) groups.push({ ...base, rentals: filter.rentals });
  return groups.length ? groups : [base];
}

export const FILTER_COPY = {
  title: b('Filters', 'Filters'),
  save: b('Filter opslaan', 'Save filter'),
  clear: b('Wissen', 'Clear'),
  location: b('Locatie', 'Location'),
  locationHint: b('Stad of postcode', 'City or postcode'),
  useGps: b('Gebruik GPS voor stad', 'Use GPS for city'),
  locating: b('Locatie ophalen…', 'Getting location…'),
  distance: b('Afstand', 'Distance'),
  cuisine: b('Keuken', 'Cuisine'),
  cuisineRegion: b('Hoofdcategorie', 'Main category'),
  cuisineSub: b('Subcategorie', 'Subcategory'),
  cuisineAny: b('Alles in deze categorie', 'All in this category'),
  cuisineDone: b('Klaar', 'Done'),
  drinks: b('Drank', 'Drinks'),
  services: b('Diensten', 'Services'),
  rental: b('Verhuur', 'Rental'),
  diet: b('Dieet', 'Diet'),
  maxPrice: b('Max. prijs per persoon', 'Max price per person'),
  members: b('Lidmaatschap', 'Members'),
  rating: b('Beoordeling', 'Rating'),
  ratingLogin: b('Log in om op beoordeling te filteren.', 'Log in to filter by rating.'),
  favorites: b('Favorieten', 'Favorites'),
  favoritesLogin: b('Log in om favorieten te filteren.', 'Log in to filter by favorites.'),
  noOptions: b('Nog geen opties beschikbaar.', 'No options available yet.'),
  gpsDenied: b('Locatietoegang is geweigerd.', 'Location access was denied.'),
  gpsFailed: b('Stad kon niet via GPS worden bepaald.', 'Could not detect the city from GPS.'),
};
