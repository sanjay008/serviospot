import type { CuisineRegion } from '@/flow2/data/appOptions';
import type { ApiRecord } from '@/api/types';
import type { Fulfilment, TaskKey } from '@/flow2/data/types';

export type DrinkType = 'soft' | 'alcohol' | 'both';

export type ProviderOffer = {
  offersFood: boolean;
  offersDrinks: boolean;
  offersStaff: boolean;
  offersWarm: boolean;
  offersTableware: boolean;
  cuisineRegions: string[];
  cuisines: string[];
  customCuisines: string[];
  drinkOfferings: string[];
  serviceOfferings: string[];
  rentalItems: string[];
  tasks: string[];
  fulfilments: Fulfilment[];
  defaultRegion: string;
  defaultCuisine: string;
  defaultDrinkType: DrinkType | '';
};

const FOOD_CODES = new Set(['food', 'foods_drinks', 'warm', 'buffet', 'dessert', 'desserts', 'snacks']);
const DRINK_CODES = new Set(['drinks', 'bar']);
const STAFF_CODES = new Set(['staff', 'serve', 'service']);
const WARM_CODES = new Set(['warm', 'warming']);
const TABLEWARE_CODES = new Set(['realware', 'plasticware', 'ware', 'gear', 'crockery_serving', 'glassware_cutlery', 'real', 'plastic']);
const ALCOHOL_DRINK = /cocktail|alcohol|beer|wine|spirit|mixed/i;
const SOFT_DRINK = /juice|mocktail|soft|water|coffee|tea|non_alcoholic/i;

function codesOf(value: unknown): string[] {
  const rows = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return [...new Set(rows.flatMap((item) => {
    if (typeof item === 'string' && item.trim()) return [item.trim()];
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const code = record.code ?? record.value ?? record.id;
      return typeof code === 'string' && code.trim() ? [code.trim()] : [];
    }
    return [];
  }))];
}

function sourceOf(provider: ApiRecord | null | undefined): ApiRecord {
  if (!provider) return {};
  const nested = provider.provider ?? provider.vendor ?? provider.details;
  return nested && typeof nested === 'object' && !Array.isArray(nested) ? nested as ApiRecord : provider;
}

function flagOn(value: unknown) {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'yes';
}

function hasFlag(source: ApiRecord, ...keys: string[]) {
  return keys.some((key) => key in source);
}

function drinkOfferingsOf(source: ApiRecord) {
  return codesOf(source.drink_offerings);
}

export function drinkTypesFromOfferings(offerings: string[]): DrinkType[] | null {
  if (!offerings.length) return null;
  const alcohol = offerings.some((code) => code === 'alcohol' || code === 'both' || ALCOHOL_DRINK.test(code));
  const soft = offerings.some((code) => code === 'soft' || code === 'both' || SOFT_DRINK.test(code));
  if (alcohol && soft) return ['soft', 'alcohol', 'both'];
  if (alcohol) return ['alcohol'];
  if (soft) return ['soft'];
  return null;
}

export function providerOfferOf(provider: ApiRecord | null | undefined, regions: CuisineRegion[]): ProviderOffer {
  const source = sourceOf(provider);
  const services = codesOf(source.services).map((code) => code.toLowerCase());
  const cuisineRegions = codesOf(source.cuisine_regions);
  const customCuisines = codesOf(source.custom_cuisines);
  const cuisines = [...codesOf(source.cuisines), ...codesOf(source.vendor_cuisines), ...customCuisines];
  const drinkOfferings = drinkOfferingsOf(source);
  const serviceOfferings = codesOf(source.service_offerings);
  const rentalItems = codesOf(source.rental_items);
  const serviceSet = new Set([...services, ...serviceOfferings.map((code) => code.toLowerCase())]);
  const rentalSet = new Set(rentalItems.map((code) => code.toLowerCase()));
  const hasFoodCuisine = cuisineRegions.length > 0 || cuisines.length > 0;
  const knownOffer = services.length > 0 || hasFoodCuisine || drinkOfferings.length > 0 || serviceOfferings.length > 0 || rentalItems.length > 0;
  const offerOptions = source.offer_options && typeof source.offer_options === 'object' && !Array.isArray(source.offer_options)
    ? source.offer_options as ApiRecord
    : null;
  const offersFood = services.includes('food')
    || hasFoodCuisine
    || (services.length === 0 && [...serviceSet].some((code) => FOOD_CODES.has(code)))
    || !knownOffer;
  const offersDrinks = services.includes('drinks')
    || drinkOfferings.length > 0
    || (services.length === 0 && [...serviceSet].some((code) => DRINK_CODES.has(code)));
  const offersStaff = offerOptions && 'staff' in offerOptions
    ? flagOn(offerOptions.staff) || offerOptions.staff === 'yes'
    : services.includes('service')
      || [...serviceSet].some((code) => STAFF_CODES.has(code))
      || serviceOfferings.some((code) => STAFF_CODES.has(code.toLowerCase()));
  const offersWarm = offerOptions && 'warming' in offerOptions
    ? flagOn(offerOptions.warming) || offerOptions.warming === 'yes'
    : services.includes('rentals')
      || rentalSet.has('warm')
      || [...serviceSet].some((code) => WARM_CODES.has(code))
      || (rentalItems.length === 0 && offersFood);
  const tablewareOptions = codesOf(offerOptions?.tableware);
  const rentalTableware = [...rentalSet].some((code) => TABLEWARE_CODES.has(code));
  const tablewareFlag = offerOptions && 'tableware' in offerOptions ? offerOptions.tableware : undefined;
  const tablewareOff = tablewareFlag === false || tablewareFlag === 0 || tablewareFlag === '0' || tablewareFlag === 'false' || tablewareFlag === 'no';
  const offersTableware = tablewareOff
    ? false
    : tablewareOptions.length > 0
    || flagOn(tablewareFlag)
    || rentalTableware
    || (tablewareFlag === undefined && (
      services.includes('rentals')
      || (rentalItems.length === 0 && offersFood)
    ));
  const allowedCuisines = new Set(cuisines);
  const matchedRegions = regions.filter((region) =>
    cuisineRegions.includes(region.value) || region.cuisines.some((item) => allowedCuisines.has(item.value)),
  );
  const fulfilments: Fulfilment[] = [];
  if (hasFlag(source, 'pickup', 'delivery', 'onsite')) {
    if (flagOn(source.pickup)) fulfilments.push('pickup');
    if (flagOn(source.delivery)) fulfilments.push('delivery');
    if (flagOn(source.onsite)) fulfilments.push('onsite');
  }
  const drinkTypes = codesOf(offerOptions?.drink_types).length
    ? codesOf(offerOptions?.drink_types).filter((code): code is DrinkType => code === 'soft' || code === 'alcohol' || code === 'both')
    : drinkTypesFromOfferings(drinkOfferings);
  const listedCuisines = cuisines.filter((code) => regions.some((region) => region.cuisines.some((item) => item.value === code)) || customCuisines.includes(code));
  return {
    offersFood,
    offersDrinks,
    offersStaff,
    offersWarm: offersWarm || (!knownOffer),
    offersTableware: tablewareOff ? false : (offersTableware || !knownOffer),
    cuisineRegions: cuisineRegions.length ? cuisineRegions : matchedRegions.map((region) => region.value),
    cuisines,
    customCuisines,
    drinkOfferings,
    serviceOfferings,
    rentalItems,
    tasks: codesOf(offerOptions?.tasks),
    fulfilments,
    defaultRegion: matchedRegions.length === 1 ? matchedRegions[0].value : (cuisineRegions.length === 1 ? cuisineRegions[0] : ''),
    defaultCuisine: listedCuisines.length === 1 ? listedCuisines[0] : (cuisines.length === 1 ? cuisines[0] : ''),
    defaultDrinkType: drinkTypes?.length === 1 ? drinkTypes[0] : '',
  };
}

export function filterCuisineRegions(regions: CuisineRegion[], offer: ProviderOffer | null) {
  if (!offer) return regions;
  if (!offer.offersFood) return [];
  const custom = offer.customCuisines.map((name) => ({ value: name, label: { nl: name, en: name } }));
  const base = !offer.cuisineRegions.length && !offer.cuisines.length
    ? regions
    : regions.flatMap((region) => {
      if (offer.cuisineRegions.length && !offer.cuisineRegions.includes(region.value) && !region.cuisines.some((item) => offer.cuisines.includes(item.value))) {
        return [];
      }
      const cuisines = offer.cuisines.length ? region.cuisines.filter((item) => offer.cuisines.includes(item.value)) : region.cuisines;
      return cuisines.length || offer.cuisineRegions.includes(region.value) ? [{ ...region, cuisines }] : [];
    });
  if (!custom.length) return base;
  if (base.length === 1) return [{ ...base[0], cuisines: [...base[0].cuisines, ...custom.filter((item) => !base[0].cuisines.some((cuisine) => cuisine.value === item.value))] }];
  return [...base, { value: 'custom', label: { nl: 'Overige keukens', en: 'Other cuisines' }, cuisines: custom }];
}

export function drinkTypesForOffer(offer: ProviderOffer | null) {
  return drinkTypesFromOfferings(offer?.drinkOfferings ?? []);
}

export function filterByValues<T extends { value: string }>(options: T[], allowed: string[] | null) {
  if (!allowed?.length) return options;
  const set = new Set(allowed);
  const filtered = options.filter((item) => set.has(item.value));
  return filtered.length ? filtered : options;
}

export function cuisineOfferSummary(
  offer: ProviderOffer | null,
  regions: CuisineRegion[],
  labelOf: (label: CuisineRegion['label']) => string,
) {
  if (!offer) return '';
  const parts = regions.flatMap((region) => {
    const subs = region.cuisines.filter((item) => offer.cuisines.includes(item.value));
    if (!offer.cuisineRegions.includes(region.value) && !subs.length) return [];
    const regionLabel = labelOf(region.label);
    const subLabels = subs.map((item) => labelOf(item.label));
    return [subLabels.length ? `${regionLabel} · ${subLabels.join(', ')}` : regionLabel];
  });
  const custom = offer.customCuisines.filter((name) => !parts.some((part) => part.includes(name)));
  return [...parts, ...custom].join(' | ');
}

export function cuisineOfferLabels(
  offer: ProviderOffer | null,
  regions: CuisineRegion[],
  labelOf: (label: CuisineRegion['label']) => string,
) {
  if (!offer) return [];
  const labels: string[] = [];
  const seen = new Set<string>();
  const add = (value: string) => {
    const clean = value.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    labels.push(clean);
  };
  for (const region of regions) {
    const subs = region.cuisines.filter((item) => offer.cuisines.includes(item.value));
    if (!offer.cuisineRegions.includes(region.value) && !subs.length) continue;
    add(labelOf(region.label));
    for (const sub of subs) add(labelOf(sub.label));
  }
  for (const name of offer.customCuisines) add(name);
  return labels;
}

export function offeredChoices<T extends { value: string; label: { nl: string; en: string; ar?: string } }>(
  options: T[],
  allowed: string[] | undefined,
  restrict: boolean,
) {
  if (!restrict) return options;
  if (!allowed?.length) return [];
  const matched = options.filter((item) => allowed.includes(item.value));
  const extras = allowed
    .filter((code) => !options.some((item) => item.value === code))
    .map((code) => ({ value: code, label: { nl: code.replaceAll('_', ' '), en: code.replaceAll('_', ' ') } }));
  return [...matched, ...extras] as T[];
}

export function tasksForOffer<T extends { key: TaskKey }>(tasks: T[], offer: ProviderOffer | null, allowedTasks?: string[]) {
  if (allowedTasks?.length) {
    const offered = new Set(allowedTasks);
    const filtered = tasks.filter((task) => offered.has(task.key));
    return filtered.length ? filtered : tasks;
  }
  if (!offer?.serviceOfferings.length) return tasks;
  const offered = new Set(offer.serviceOfferings.map((code) => code.toLowerCase()));
  const map: Record<TaskKey, string[]> = {
    decorate: ['decoration', 'decorate'],
    buffet: ['food', 'buffet', 'serve'],
    serve: ['serve', 'staff', 'service'],
    bar: ['bar', 'drinks'],
    wash: ['wash', 'staff', 'service'],
    clean: ['clean', 'staff', 'service', 'decoration'],
  };
  const filtered = tasks.filter((task) => map[task.key].some((code) => offered.has(code)));
  return filtered.length ? filtered : tasks;
}

export function wareForOffer<T extends { value: string }>(options: T[], offer: ProviderOffer | null) {
  if (!offer) return options;
  if (!offer.offersTableware) return options.filter((item) => item.value === 'own');
  if (!offer.rentalItems.length) return options;
  const rentals = new Set(offer.rentalItems.map((code) => code.toLowerCase()));
  const offersCrockery = rentals.has('crockery_serving') || rentals.has('realware') || rentals.has('ware') || rentals.has('real') || rentals.has('plastic') || rentals.has('plasticware');
  if (offersCrockery || rentals.has('glassware_cutlery')) return options;
  return options.filter((item) => {
    if (item.value === 'own') return true;
    if (item.value === 'real') return rentals.has('realware') || rentals.has('ware') || rentals.has('real');
    if (item.value === 'plastic') return rentals.has('plasticware') || rentals.has('plastic');
    return true;
  });
}
