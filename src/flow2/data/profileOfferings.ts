export type OfferingDraft = {
  cuisine_regions: string[];
  cuisines: string[];
  custom_cuisines: string[];
  drink_offerings: string[];
  service_offerings: string[];
  rental_items: string[];
};

export const categories = {
  drinks: 'drink_offerings',
  service: 'service_offerings',
  rentals: 'rental_items',
} as const;

export function initialSections(draft: OfferingDraft) {
  const sections = draft.cuisine_regions.length || draft.cuisines.length || draft.custom_cuisines.length ? ['foods_drinks'] : [];
  for (const [code, field] of Object.entries(categories)) {
    if (draft[field].length) sections.push(code);
  }
  return sections;
}

export function activeOfferings(draft: OfferingDraft, sections: string[]): OfferingDraft {
  const result = { ...draft };
  if (!sections.includes('foods_drinks')) {
    result.cuisine_regions = [];
    result.cuisines = [];
    result.custom_cuisines = [];
  }
  for (const [code, field] of Object.entries(categories)) {
    if (!sections.includes(code)) result[field] = [];
  }
  return result;
}

export function toggle(values: string[], code: string) {
  return values.includes(code) ? values.filter((value) => value !== code) : [...values, code];
}

export function toggleRegion(draft: OfferingDraft, code: string, regions: { value: string; cuisines: { value: string }[] }[]) {
  const cuisine_regions = toggle(draft.cuisine_regions, code);
  const removed = regions.find((region) => region.value === code)?.cuisines ?? [];
  const remaining = regions.filter((region) => cuisine_regions.includes(region.value));
  const cuisines = draft.cuisines.filter((value) =>
    !removed.some((item) => item.value === value) || remaining.some((region) => region.cuisines.some((item) => item.value === value)));
  return { ...draft, cuisine_regions, cuisines };
}
