import { apiMediaUri } from '@/api/media';
import type { ApiRecord } from '@/api/types';

export type BannerPlacement = 'home' | 'packages';

export type BannerSlide = {
  id: string;
  image: string;
  providerId?: string;
  vendorName?: string;
  sortOrder: number;
};

export const BANNER_SIZE = { width: 1180, height: 500 };

const isRecord = (value: unknown): value is ApiRecord => !!value && typeof value === 'object' && !Array.isArray(value);

export function bannerSizeOf(data: unknown) {
  const record = unwrap(data);
  const size = isRecord(record?.size) ? record.size : null;
  const width = Number(size?.width);
  const height = Number(size?.height);
  if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) return { width, height };
  return BANNER_SIZE;
}

export function bannerSlidesOf(data: unknown, placement: BannerPlacement): BannerSlide[] {
  return bannerRowsOf(data, placement)
    .map(mapBanner)
    .filter((row): row is BannerSlide => !!row)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
}

function unwrap(data: unknown): ApiRecord | null {
  if (!isRecord(data)) return null;
  if (isRecord(data.data) && (Array.isArray(data.data.banners) || Array.isArray(data.data.home) || Array.isArray(data.data.packages) || isRecord(data.data.size))) {
    return data.data;
  }
  return data;
}

function bannerRowsOf(data: unknown, placement: BannerPlacement): ApiRecord[] {
  if (Array.isArray(data)) return data.filter(isRecord);
  const record = unwrap(data);
  if (!record) return [];
  if (Array.isArray(record.banners)) return record.banners.filter(isRecord);
  if (Array.isArray(record[placement])) return record[placement].filter(isRecord);
  return [];
}

function mapBanner(row: ApiRecord): BannerSlide | null {
  const raw = typeof row.image === 'string' ? row.image.trim() : '';
  const image = apiMediaUri(raw) ?? raw;
  if (!image) return null;
  const provider = row.provider_id;
  const providerId = provider == null || provider === '' ? undefined : String(provider);
  const vendorName = typeof row.vendor_name === 'string' && row.vendor_name.trim() ? row.vendor_name.trim() : undefined;
  const sortOrder = Number(row.sort_order);
  return {
    id: String(row.id ?? image),
    image,
    providerId,
    vendorName,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
  };
}
