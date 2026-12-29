import { recordOf } from '@/api/mappers';

export type HeaderMode = 'default' | 'plan' | 'custom' | '';

export type PlanFeatureSet = {
  present: boolean;
  headerMode: HeaderMode;
  maxServices: number | null | undefined;
  maxPackages: number | null | undefined;
  galleryEnabled: boolean;
  packagesEnabled: boolean;
  chatEnabled: boolean;
  reviewsEnabled: boolean;
  premiumBadge: boolean;
  calendarEnabled: boolean;
  templatesEnabled: boolean;
  analyticsEnabled: boolean;
  leadsEnabled: boolean;
  publicContact: boolean;
};

const EMPTY: PlanFeatureSet = {
  present: false,
  headerMode: '',
  maxServices: undefined,
  maxPackages: undefined,
  galleryEnabled: true,
  packagesEnabled: true,
  chatEnabled: true,
  reviewsEnabled: true,
  premiumBadge: false,
  calendarEnabled: false,
  templatesEnabled: false,
  analyticsEnabled: false,
  leadsEnabled: true,
  publicContact: true,
};

export function flagTrue(value: unknown) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

export function flagFalse(value: unknown) {
  return value === false || value === 0 || value === '0' || value === 'false';
}

function numberOrNull(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function headerModeOf(value: unknown): HeaderMode {
  const mode = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return mode === 'default' || mode === 'plan' || mode === 'custom' ? mode : '';
}

function sourcesOf(payload: unknown): Record<string, unknown>[] {
  const root = recordOf(payload);
  if (!root) return [];
  const nested = [
    recordOf(root, 'plan_features'),
    recordOf(root, 'plan'),
    recordOf(root, 'subscription'),
    recordOf(root, 'profile'),
    recordOf(root, 'vendor'),
    recordOf(root, 'provider'),
    recordOf(root, 'dashboard'),
    recordOf(root, 'onboarding'),
  ].filter((item): item is Record<string, unknown> => !!item);
  const deeper = nested.flatMap((item) => {
    const features = recordOf(item, 'plan_features');
    return features ? [item, features] : [item];
  });
  return [root, ...deeper];
}

function firstDefined<T>(rows: Record<string, unknown>[], key: string, read: (value: unknown) => T | undefined): T | undefined {
  for (const row of rows) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
    const value = read(row[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

export function planFeaturesOf(...payloads: unknown[]): PlanFeatureSet {
  const rows = payloads.flatMap(sourcesOf);
  if (!rows.length) return EMPTY;
  const present = rows.some((row) => recordOf(row, 'plan_features') || 'gallery_enabled' in row || 'packages_enabled' in row || 'chat_enabled' in row || 'header_mode' in row);
  const bool = (key: string, fallback: boolean) => {
    const value = firstDefined(rows, key, (item) => flagTrue(item) ? true : flagFalse(item) ? false : undefined);
    return value ?? fallback;
  };
  return {
    present,
    headerMode: firstDefined(rows, 'header_mode', headerModeOf) ?? '',
    maxServices: firstDefined(rows, 'max_services', numberOrNull),
    maxPackages: firstDefined(rows, 'max_packages', numberOrNull),
    galleryEnabled: present ? bool('gallery_enabled', false) : true,
    packagesEnabled: present ? bool('packages_enabled', false) : true,
    chatEnabled: present ? bool('chat_enabled', true) : true,
    reviewsEnabled: present ? bool('reviews_enabled', false) : true,
    premiumBadge: bool('premium_badge', false),
    calendarEnabled: bool('calendar_enabled', false),
    templatesEnabled: bool('templates_enabled', false),
    analyticsEnabled: bool('analytics_enabled', false),
    leadsEnabled: present ? bool('leads_enabled', true) : true,
    publicContact: present ? bool('public_contact', true) : true,
  };
}

export function isUpgradeRequired(value: unknown, depth = 0): boolean {
  if (depth > 4 || !value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (flagTrue(record.upgrade_required) || flagTrue(record.upgradeRequired)) return true;
  return isUpgradeRequired(record.data, depth + 1) || isUpgradeRequired(record.error, depth + 1) || isUpgradeRequired(record.payload, depth + 1);
}

export function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === 'string') return item.trim();
    if (item && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      const text = row.code ?? row.value ?? row.name ?? row.id;
      return typeof text === 'string' ? text.trim() : '';
    }
    return '';
  }).filter(Boolean);
}

export function serviceGroupsOf(payload: unknown) {
  const rows = sourcesOf(payload);
  const list = (key: string) => {
    for (const row of rows) {
      if (Array.isArray(row[key])) return stringList(row[key]);
    }
    return [] as string[];
  };
  const hasVisible = rows.some((row) => Array.isArray(row.visible_services));
  return { services: list('services'), visibleServices: list('visible_services'), hasVisible };
}

export const SERVICE_GROUP_LABELS: Record<string, string> = {
  foods_drinks: 'Foods & drinks',
  drinks: 'Drinks',
  service: 'Service',
  rentals: 'Rentals',
};
