import type { CuisineRegion } from './appOptions';

export function validateCustomCuisine(input: string, existing: string[], regions: CuisineRegion[]) {
  const name = input.trim();
  if (!name) return 'Enter a cuisine name.';
  if (Array.from(name).length > 80) return 'Cuisine names must be 80 characters or fewer.';

  const normalized = name.toLowerCase();
  const matches = (item: string) => item.trim().toLowerCase() === normalized;
  if (existing.some(matches) || regions.some((region) =>
    region.cuisines.some(({ value, label }) => [value, label.en, label.nl].some(matches))
  )) return 'This cuisine is already in the list.';
  return '';
}

export function offeringOptions(sections: { code: string; label: string }[], names: string[]) {
  const options = new Map(sections.map(({ code, label }) => [code, label]));
  const labels = new Set(sections.map(({ label }) => label.trim().toLowerCase()));
  for (const name of names) {
    const normalized = name.trim().toLowerCase();
    if (!normalized || labels.has(normalized)) continue;
    const key = `custom:${normalized}`;
    labels.add(normalized);
    options.set(key, name);
  }
  return options;
}
