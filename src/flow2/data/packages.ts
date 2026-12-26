import type { VendorOffering } from '../../api/vendorApi';

export function packageChoices(rows: unknown, lang: string, category = false) {
  // Older Redux entries predate the getCategories response transform.
  if (category && rows && typeof rows === 'object' && 'categories' in rows) {
    rows = rows.categories;
  }
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row => {
    const code = category ? row?.code : row?.value || row?.code;
    if (typeof code !== 'string' || !code.trim()) return [];
    const label = [row['label_' + lang], row.label, row.label_en, row.name, code]
      .find(value => typeof value === 'string' && value.trim());
    return [{ code, label: String(label) }];
  });
}

export function packageDraft(item?: VendorOffering) {
  const description = item?.description?.trim() ?? '';
  const legacy = description.match(/^Serves (\d+) people\. Includes:\s*(.*)$/i);
  const dishes = Array.isArray(item?.dishes) ? item.dishes : [];
  const fallback = typeof item?.dishes === 'string' ? item.dishes : legacy ? legacy[2] : '';
  return {
    title: item?.title?.trim() ?? '',
    number_of_guests: item?.number_of_guests ?? (legacy ? Number(legacy[1]) : item ? null : 50),
    category: item?.category ?? '',
    description: legacy ? '' : description,
    price_cents: Number(item?.price_cents ?? 0),
    dishes: dishes.length ? dishes : fallback.split(/[,;\n]/).map(value => value.trim()).filter(Boolean),
    capabilities: item?.capabilities ?? [],
    diet: item?.diet ?? [],
  };
}

type PackageDraft = ReturnType<typeof packageDraft>;

export function changedPackageFields(original: PackageDraft, next: PackageDraft) {
  const changes: Partial<PackageDraft> = {};
  function compare<K extends keyof PackageDraft>(key: K) {
    const previous = original[key];
    const value = next[key];
    if (Array.isArray(value) && Array.isArray(previous)) {
      const ordered = key === 'dishes';
      const before = ordered ? previous : [...previous].sort();
      const after = ordered ? value : [...value].sort();
      if (before.length === after.length && before.every((entry, i) => entry === after[i])) return;
    } else if (previous === value) return;
    changes[key] = value;
  }
  (Object.keys(next) as (keyof PackageDraft)[]).forEach(compare);
  const { number_of_guests, ...rest } = changes;
  return number_of_guests == null ? rest : { ...rest, number_of_guests };
}

export function packageMoney(cents: number, currency: unknown, lang: string) {
  const code = typeof currency === 'string' && /^[a-z]{3}$/i.test(currency) ? currency : 'EUR';
  return new Intl.NumberFormat(lang === 'nl' ? 'nl-NL' : lang === 'ar' ? 'ar' : 'en-GB', {
    style: 'currency', currency: code,
  }).format(cents / 100);
}
