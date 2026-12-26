import { recordOf, textOf } from '@/api/mappers';
import { apiMediaUri } from '@/api/media';
import type { ApiRecord, UploadVendorImagesReply, VendorGalleryImage, VendorImageReject, VendorImageSpec, VendorImagesReply } from '@/api/types';

export const DEFAULT_IMAGE_SPEC: Required<VendorImageSpec> = {
  max_images: 10,
  aspect_ratio: '9:16',
  orientation: 'portrait',
  tolerance: 0.02,
  message: 'Upload up to 10 portrait images in 9:16 format.',
};

const PORTRAIT_RATIO = 9 / 16;

export type PreparedImage = {
  uri: string;
  dataUri: string;
  width: number;
  height: number;
  name?: string;
};

function asNumber(value: unknown) {
  const next = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(next) ? next : undefined;
}

function galleryOf(value: unknown): VendorGalleryImage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry, index) => {
    if (typeof entry === 'string' && entry.trim()) {
      return [{ id: index + 1, url: apiMediaUri(entry) ?? entry, sort_order: index }];
    }
    if (!entry || typeof entry !== 'object') return [];
    const row = entry as ApiRecord;
    const url = textOf(row, 'url', 'image', 'image_url', 'photo', 'path');
    const id = asNumber(row.id) ?? index + 1;
    if (!url) return [];
    return [{
      id,
      url: apiMediaUri(url) ?? url,
      width: asNumber(row.width),
      height: asNumber(row.height),
      sort_order: asNumber(row.sort_order) ?? index,
    }];
  }).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

function specOf(value: unknown): VendorImageSpec {
  if (!value || typeof value !== 'object') return { ...DEFAULT_IMAGE_SPEC };
  const row = value as ApiRecord;
  return {
    max_images: asNumber(row.max_images) ?? DEFAULT_IMAGE_SPEC.max_images,
    aspect_ratio: textOf(row, 'aspect_ratio') || DEFAULT_IMAGE_SPEC.aspect_ratio,
    orientation: textOf(row, 'orientation') || DEFAULT_IMAGE_SPEC.orientation,
    tolerance: asNumber(row.tolerance) ?? DEFAULT_IMAGE_SPEC.tolerance,
    message: textOf(row, 'message') || DEFAULT_IMAGE_SPEC.message,
  };
}

/** Reads getVendorImages, or the matching fields now returned on the vendor profile. */
export function parseVendorImages(data: unknown, fallback?: unknown): VendorImagesReply {
  const root = recordOf(data);
  const primary = root && 'gallery' in root ? root : recordOf(root, 'profile', 'provider', 'vendor_images', 'images');
  const extra = recordOf(fallback, 'profile', 'vendor', 'provider');
  const source = primary ?? extra;
  const gallery = galleryOf(source?.gallery ?? extra?.gallery).slice(0, DEFAULT_IMAGE_SPEC.max_images);
  const spec = specOf(source?.spec ?? extra?.spec);
  const max = Math.min(DEFAULT_IMAGE_SPEC.max_images, asNumber(source?.max_images) ?? spec.max_images ?? DEFAULT_IMAGE_SPEC.max_images);
  const count = asNumber(source?.count ?? source?.gallery_count) ?? gallery.length;
  const remaining = asNumber(source?.remaining) ?? Math.max(0, max - count);
  // Explicit nulls from the image endpoint represent deletions, even if the profile cache is older.
  const logo = source && 'logo' in source ? textOf(source, 'logo') : textOf(source, 'photo') || textOf(extra, 'logo', 'photo');
  const header = source && 'header_image' in source ? textOf(source, 'header_image') : textOf(source, 'header') || textOf(extra, 'header_image', 'header');
  return {
    logo: apiMediaUri(logo) ?? null,
    photo: apiMediaUri(logo) ?? null,
    header_image: apiMediaUri(header) ?? null,
    gallery,
    count,
    max_images: max,
    remaining,
    spec,
  };
}

export function parseUploadReply(data: unknown): UploadVendorImagesReply {
  const record = recordOf(data) ?? (data && typeof data === 'object' && !Array.isArray(data) ? data as ApiRecord : null);
  const rejected = Array.isArray(record?.rejected) ? record.rejected.filter((item): item is VendorImageReject => !!item && typeof item === 'object') : [];
  const accepted = galleryOf(record?.accepted);
  return { ...parseVendorImages(data), accepted, rejected };
}

export function isPortrait916(width: number, height: number, tolerance = DEFAULT_IMAGE_SPEC.tolerance) {
  if (!(width > 0 && height > width)) return false;
  return Math.abs(width / height - PORTRAIT_RATIO) <= tolerance;
}

export function portraitCropRect(width: number, height: number) {
  const current = width / height;
  if (current > PORTRAIT_RATIO) {
    const cropWidth = Math.max(1, Math.round(height * PORTRAIT_RATIO));
    return { originX: Math.max(0, Math.round((width - cropWidth) / 2)), originY: 0, width: Math.min(cropWidth, width), height };
  }
  const cropHeight = Math.max(1, Math.round(width / PORTRAIT_RATIO));
  return { originX: 0, originY: Math.max(0, Math.round((height - cropHeight) / 2)), width, height: Math.min(cropHeight, height) };
}

async function manipulator() {
  return import('expo-image-manipulator');
}

async function uriToDataUri(uri: string) {
  if (uri.startsWith('data:')) return uri;
  const response = await fetch(uri);
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.readAsDataURL(blob);
  });
}

export async function prepareImage(uri: string, name?: string, base64?: string | null, mimeType?: string | null, sourceHeight?: number): Promise<PreparedImage> {
  const source = base64 ? `data:${mimeType || 'image/jpeg'};base64,${base64}` : uri;
  const { ImageManipulator, SaveFormat } = await manipulator();
  const context = ImageManipulator.manipulate(source);
  if (sourceHeight && sourceHeight > 1920) context.resize({ height: 1920 });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.72, format: SaveFormat.JPEG, base64: true });
  const dataUri = saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : await uriToDataUri(saved.uri);
  return { uri: saved.uri || uri, dataUri, width: saved.width, height: saved.height, name };
}

export async function cropToPortrait(uri: string, width: number, height: number, name?: string): Promise<PreparedImage> {
  const source = uri.startsWith('http') ? await uriToDataUri(uri) : uri;
  const { ImageManipulator, SaveFormat } = await manipulator();
  const size = width > 0 && height > 0 ? { width, height } : await ImageManipulator.manipulate(source).renderAsync();
  const crop = portraitCropRect(size.width, size.height);
  const context = ImageManipulator.manipulate(source);
  context.crop(crop);
  if (crop.height > 1920) context.resize({ height: 1920 });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.72, format: SaveFormat.JPEG, base64: true });
  const dataUri = saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : await uriToDataUri(saved.uri);
  return { uri: saved.uri, dataUri, width: saved.width, height: saved.height, name };
}

export function rejectReason(item: VendorImageReject | undefined, fallback: string) {
  return item?.reason?.trim() || fallback;
}
