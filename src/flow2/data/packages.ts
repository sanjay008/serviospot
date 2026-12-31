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
    image: packageImageUrl(item) ?? '',
  };
}

/** Use the API image URL exactly as returned. photo is the same package URL. */
export function packageImageUrl(row?: { image?: string | null; photo?: string | null } | null) {
  const image = typeof row?.image === 'string' ? row.image.trim() : '';
  if (/^https?:\/\//i.test(image)) return image;
  const photo = typeof row?.photo === 'string' ? row.photo.trim() : '';
  return /^https?:\/\//i.test(photo) ? photo : undefined;
}

export function savedPackageImage(reply: unknown) {
  if (!reply || typeof reply !== 'object') return undefined;
  const record = reply as { image?: string | null; photo?: string | null; offering?: unknown };
  const direct = packageImageUrl(record);
  if (direct) return direct;
  if (record.offering && typeof record.offering === 'object') {
    return packageImageUrl(record.offering as { image?: string | null; photo?: string | null });
  }
  return undefined;
}

export function packageImagePayload(dataUri: string) {
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUri)) return '';
  const encoded = dataUri.slice(dataUri.indexOf(',') + 1);
  const bytes = Math.floor(encoded.length * 0.75);
  return bytes > 0 && bytes <= 3 * 1024 * 1024 ? dataUri.replace(/^data:image\/jpg;/i, 'data:image/jpeg;') : '';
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
