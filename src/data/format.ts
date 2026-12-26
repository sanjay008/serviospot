import { currentLanguage, currentLocale } from '@/localization/i18n';
import { phrase } from '@/localization/phrase';
import type { LeadStatus, Proposal, RequestStatus } from '@/data/types';

export const requestLabel: Record<RequestStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  matching: 'Matching',
  receiving: 'Waiting for proposals',
  comparing: 'Comparing',
  contact_released: 'Contact released',
  event_pending: 'Awaiting outcome',
  completed: 'Completed',
  closed: 'Closed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const leadLabel: Record<LeadStatus, string> = {
  invited: 'New request',
  viewed: 'You opened it',
  available: 'You can do it',
  partial: 'Partly free',
  maybe: 'Need to check',
  unavailable: 'Cannot do it',
  proposal_draft: 'Quote not sent yet',
  proposal_submitted: 'Quote sent',
  continued: 'They picked you',
  not_selected: 'They picked someone else',
  expired: 'Too late',
  withdrawn: 'You cancelled it',
};

export function euro(cents: number | null | undefined) {
  if (cents == null) return phrase('On request', currentLanguage());
  return new Intl.NumberFormat(currentLocale(), { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export function parseEuro(input: string) {
  const n = Number(input.replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(currentLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Amsterdam',
  }).format(d);
}

export function proposalTotal(p: Pick<Proposal, 'foodCents' | 'drinksCents' | 'staffCents' | 'deliveryCents' | 'equipmentCents' | 'otherCents' | 'discountCents'>) {
  return p.foodCents + p.drinksCents + p.staffCents + p.deliveryCents + p.equipmentCents + p.otherCents - p.discountCents;
}

export function perPersonCents(total: number, guests: number) {
  if (!guests) return null;
  return Math.round(total / guests);
}

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function toggleIn(list: string[], item: string) {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

export function normalizeVendorPhone(input: string) {
  const compact = input.replace(/[\s().-]/g, '');
  // Require a full national number after both prefixes to preserve Dutch area codes starting with 31.
  const duplicate = compact.match(/^(?:\+|00)?31(?:\+|00)?310?(\d{9})$/);
  return duplicate ? `+31 ${duplicate[1]}` : input.trim();
}

/** Splits "+31 6 1234 5678" or "06 1234 5678" into the country code and number the API expects. */
export function splitPhone(input: string) {
  const digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+31')) return { country_code: '31', phone: digits.slice(3) };
  if (digits.startsWith('+')) return { country_code: digits.slice(1, 3), phone: digits.slice(3) };
  return { country_code: '31', phone: digits.replace(/^0/, '') };
}

/** Returns national digits without a repeated country prefix for APIs that receive country_code separately. */
export function nationalPhoneDigits(input: string, countryCode: string) {
  const code = countryCode.replace(/\D/g, '');
  let digits = input.replace(/\D/g, '').replace(/^00/, '');
  while (code && digits.startsWith(code)) digits = digits.slice(code.length);
  return digits.replace(/^0+/, '');
}

/** Formats an API phone value as one country prefix plus a national number. */
export function formatPhoneForCountry(input: string, countryCode: string) {
  const code = countryCode.replace(/\D/g, '');
  let digits = input.replace(/\D/g, '').replace(/^00/, '');
  if (!code) return input.trim();
  while (digits.startsWith(code)) digits = digits.slice(code.length);
  digits = digits.replace(/^0+/, '');
  return digits ? `+${code} ${digits}` : '';
}

export function containsContact(text: string) {
  return /(\+?\d[\d\s\-()]{8,}\d)|([^\s@]+@[^\s@]+\.[^\s@]+)|(https?:\/\/|www\.)/i.test(text);
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
