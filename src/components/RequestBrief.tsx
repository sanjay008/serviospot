import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ApiRecord } from '@/api/types';
import { euro } from '@/data/format';
import { Card } from '@/flow2/components/Card';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { palette, spacing } from '@/flow2/constants/theme';
import { currentAppOptions, useAppOptions } from '@/flow2/data/appOptions';
import { b, labelOf, optionText } from '@/flow2/data/options';
import type { Lang } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'accent';

const HIDDEN = new Set([
  'id', 'request_id', 'provider_id', 'vendor_id', 'outcome_vendor_id', 'outcome_provider_id',
  'parent_request_id', 'revision', 'revision_number', 'created_at', 'updated_at', 'deleted_at',
  'user_id', 'customer_id', 'draft_id', 'token', 'lead_id', 'proposal_id',
]);

const STATUS_LABELS: Record<string, { nl: string; en: string; tone: Tone }> = {
  draft: { nl: 'Concept', en: 'Draft', tone: 'neutral' },
  submitted: { nl: 'Verstuurd', en: 'Submitted', tone: 'accent' },
  open: { nl: 'Open', en: 'Open', tone: 'accent' },
  pending: { nl: 'In afwachting', en: 'Pending', tone: 'warn' },
  matched: { nl: 'Gekoppeld', en: 'Matched', tone: 'good' },
  contact_released: { nl: 'Contact gedeeld', en: 'Contact Shared', tone: 'good' },
  continued: { nl: 'In gesprek', en: 'In conversation', tone: 'accent' },
  proposal: { nl: 'Voorstel ontvangen', en: 'Proposal received', tone: 'accent' },
  closed: { nl: 'Gesloten', en: 'Closed', tone: 'neutral' },
  cancelled: { nl: 'Geannuleerd', en: 'Cancelled', tone: 'bad' },
  canceled: { nl: 'Geannuleerd', en: 'Cancelled', tone: 'bad' },
  completed: { nl: 'Afgerond', en: 'Completed', tone: 'good' },
  expired: { nl: 'Verlopen', en: 'Expired', tone: 'warn' },
  updated: { nl: 'Bijgewerkt', en: 'Updated', tone: 'accent' },
  closed_no_match: { nl: 'Gesloten – geen match', en: 'Closed – No Match', tone: 'neutral' },
  needs_reconfirm: { nl: 'Opnieuw bevestigen', en: 'Needs Reconfirmation', tone: 'warn' },
  interested: { nl: 'Geïnteresseerd', en: 'Interested', tone: 'good' },
  rejected: { nl: 'Afgewezen', en: 'Rejected', tone: 'bad' },
};

const PAST_STATUSES = new Set(['closed', 'closed_no_match', 'cancelled', 'canceled', 'completed', 'expired']);
const UPDATABLE_STATUSES = new Set(['submitted', 'distributed', 'receiving_responses', 'contact_released']);

export function isPastRequest(status: string) {
  return PAST_STATUSES.has(status.toLowerCase());
}

export function canUpdateRequest(status: string) {
  return UPDATABLE_STATUSES.has(status.trim().toLowerCase());
}

export function requestStatus(status: string) {
  return STATUS_LABELS[status.toLowerCase()] ?? null;
}

export function readableStatus(status: string) {
  return readable(status);
}

export function requestReference(record: ApiRecord, fallback = '') {
  const explicit = text(record, 'reference', 'request_number', 'public_id', 'code');
  if (explicit) return explicit.startsWith('#') ? explicit : `#${explicit}`;
  const raw = text(record, 'request_id', 'id') || fallback;
  if (/^\d+$/.test(raw)) return `#REQ-${raw.padStart(3, '0')}`;
  return raw ? `#${raw.replace(/^#/, '')}` : '';
}

export function requestTitle(record: ApiRecord, lang: Lang) {
  const details = detailsOf(record);
  const occasion = text(details, 'occasion') || text(record, 'occasion');
  const eventType = text(record, 'event_type') || text(details, 'event_type');
  const occasions = currentAppOptions().occasions;
  const code = occasions.some((item) => item.value === occasion) ? occasion : occasions.some((item) => item.value === eventType) ? eventType : '';
  if (code) return labelOf(occasions, code, lang);
  const named = text(record, 'event_name', 'title') || eventType;
  return named && named.toLowerCase() !== 'event' ? readable(named) : optionText(b('Evenement', 'Event'), lang);
}

export function requestDate(value: string | undefined, lang: Lang) {
  return prettyDate(value ?? '', lang);
}

export function requestGuestLabel(value: unknown, lang: Lang) {
  return guestLabel(value, lang);
}

/** Prefer the nested request, then fill any missing fields from the parent lead. */
export function requestRecord(lead: ApiRecord | null | undefined): ApiRecord | null {
  if (!lead) return null;
  const nested = lead.request && typeof lead.request === 'object' && !Array.isArray(lead.request) ? lead.request as ApiRecord : null;
  if (!nested) return lead;
  const nestedDetails = detailsOf(nested);
  const leadDetails = detailsOf(lead);
  const details = {
    ...leadDetails,
    ...nestedDetails,
    drink_offerings: firstList(nestedDetails.drink_offerings, nested.drink_offerings, lead.drink_offerings, leadDetails.drink_offerings),
    service_offerings: firstList(nestedDetails.service_offerings, nested.service_offerings, lead.service_offerings, leadDetails.service_offerings),
    rental_items: firstList(nestedDetails.rental_items, nested.rental_items, lead.rental_items, leadDetails.rental_items),
  };
  return { ...lead, ...nested, details };
}

function firstList(...values: unknown[]) {
  for (const value of values) {
    const items = list(value);
    if (items.length) return items;
  }
  return [];
}

export function PreviewServices({ request, detailed = false }: { request: ApiRecord; detailed?: boolean }) {
  const { t, lang } = useApp();
  const options = useAppOptions();
  const type = useType();
  const details = detailsOf(request);
  const cuisines = list(request.cuisines ?? details.cuisines);
  const drinks = firstList(details.drink_offerings, request.drink_offerings);
  const services = firstList(details.service_offerings, request.service_offerings);
  const rentals = firstList(details.rental_items, request.rental_items);
  const rows = [
    [t(b('Keuken', 'Cuisine')), join(cuisines.map((code) => named(code, lang, options.cuisines)))],
    [t(b('Drank', 'Drinks')), join(drinks.map((code) => named(code, lang, options.drinkOfferings)))],
    [t(b('Diensten', 'Services')), join(services.map((code) => named(code, lang, options.serviceOfferings)))],
    [t(b('Verhuur', 'Rental')), join(rentals.map((code) => named(code, lang, options.rentalItems)))],
  ];
  if (detailed) return rows.map(([label, value]) => <LeadRow key={label} label={label} value={value} />);
  return rows.map(([label, value]) => value ? (
    <View key={label} style={styles.line}>
      <Text style={[styles.lineLabel, { fontSize: type.caption }]}>{label}</Text>
      <Text style={[styles.lineValue, { fontSize: type.secondary }]}>{value}</Text>
    </View>
  ) : null);
}

function LeadRow({ label, value }: { label: string; value: string }) {
  const type = useType();
  if (!value) return null;
  const stack = value.length > 28 || label.length > 28;
  return (
    <View style={[styles.row, stack && styles.stack]}>
      <Text style={[styles.label, stack && styles.stackText, { fontSize: type.secondary }]}>{label}</Text>
      <Text style={[styles.value, stack && styles.stackValue, { fontSize: type.secondary }]}>{value}</Text>
    </View>
  );
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <SectionTitle title={title} />
      <View>{children}</View>
    </Card>
  );
}

export function VendorRequestBrief({ request, preview }: { request: ApiRecord; preview: boolean }) {
  const { t, lang } = useApp();
  useAppOptions();
  const type = useType();
  const title = requestTitle(request, lang);
  const date = prettyDate(field(request, 'event_date', 'date'), lang);
  const time = timeRange(request, lang);
  const place = preview ? field(request, 'city') : [field(request, 'city'), field(request, 'postcode')].filter(Boolean).join(', ');
  const sections = cateringSections(request, lang, t);
  const eventName = field(request, 'event_name');
  return (
    <View style={styles.wrap}>
      <SectionCard title={title}>
        <LeadRow label={t(b('Evenementnaam', 'Event name'))} value={eventName && eventName.toLowerCase() !== 'event' ? eventName : ''} />
        <LeadRow label={t(b('Datum', 'Date'))} value={date} />
        <LeadRow label={t(b('Tijd', 'Time'))} value={time} />
        <LeadRow label={t(b('Gasten', 'Guest count'))} value={guestLabel(field(request, 'guest_count', 'guests'), lang)} />
        {!preview ? <LeadRow label={t(b('Adres', 'Address'))} value={field(request, 'address')} /> : null}
        <LeadRow label={t(b('Plaats', 'City and postcode'))} value={place} />
        <LeadRow label={t(b('Locatie', 'Venue type'))} value={named(field(request, 'venue_type'), lang, currentAppOptions().venueTypes)} />
        <LeadRow label={t(b('Flexibiliteit', 'Date flexibility'))} value={flexibilityLabel(request.flexible_date ?? detailsOf(request).flexible_date, t)} />
      </SectionCard>
      {sections.map((section) => (
        <SectionCard key={section.title} title={section.title}>
          {section.rows.map((item) => <LeadRow key={`${section.title}-${item.label}`} {...item} />)}
          {section.note ? <Text style={[styles.note, { fontSize: type.secondary }]}>{section.note}</Text> : null}
        </SectionCard>
      ))}
    </View>
  );
}

export function RequestBrief({ request }: { request: ApiRecord }) {
  const { t, lang } = useApp();
  useAppOptions();
  const type = useType();
  const title = requestTitle(request, lang);
  const date = prettyDate(field(request, 'event_date', 'date'), lang);
  const time = timeRange(request, lang);
  const place = [field(request, 'city'), field(request, 'postcode')].filter(Boolean).join(', ');
  const sections = cateringSections(request, lang, t);
  const eventName = field(request, 'event_name');
  return (
    <View style={styles.wrap}>
      <SectionCard title={title}>
        <LeadRow label={t(b('Evenementnaam', 'Event name'))} value={eventName && eventName.toLowerCase() !== 'event' ? eventName : ''} />
        <LeadRow label={t(b('Datum', 'Date'))} value={date} />
        <LeadRow label={t(b('Tijd', 'Time'))} value={time} />
        <LeadRow label={t(b('Gasten', 'Guest count'))} value={guestLabel(field(request, 'guest_count', 'guests'), lang)} />
        <LeadRow label={t(b('Adres', 'Address'))} value={field(request, 'address')} />
        <LeadRow label={t(b('Plaats', 'City and postcode'))} value={place} />
        <LeadRow label={t(b('Locatie', 'Venue type'))} value={named(field(request, 'venue_type'), lang, currentAppOptions().venueTypes)} />
        <LeadRow label={t(b('Flexibiliteit', 'Date flexibility'))} value={flexibilityLabel(request.flexible_date ?? detailsOf(request).flexible_date, t)} />
      </SectionCard>
      {sections.map((section) => (
        <SectionCard key={section.title} title={section.title}>
          {section.rows.map((row) => (
            <LeadRow key={`${section.title}-${row.label}`} label={row.label} value={row.value} />
          ))}
          {section.note ? <Text style={[styles.note, { fontSize: type.secondary }]}>{section.note}</Text> : null}
        </SectionCard>
      ))}
    </View>
  );
}

function cateringSections(record: ApiRecord, lang: Lang, t: (value: { nl: string; en: string }) => string) {
  const options = currentAppOptions();
  const details = detailsOf(record);
  const description = splitDescription(field(record, 'description'));
  const sections: { title: string; rows: { label: string; value: string }[]; note?: string }[] = [];
  const fulfilment = field(record, 'fulfilment');
  const handover = field(record, 'handover_time');
  const tasks = fulfilment === 'onsite'
    ? [...list(record.needs ?? details.needs), ...list(record.services ?? details.services)]
      .map((item) => taskName(item, lang))
      .filter((item) => item && !/^\d+$/.test(item))
    : [];
  const cuisines = list(record.cuisines ?? details.cuisines);
  const hasCuisine = cuisines.length > 0 || Boolean(field(record, 'cuisine_region'));
  const drinks = firstList(details.drink_offerings, record.drink_offerings);
  const offerServices = firstList(details.service_offerings, record.service_offerings);
  const rentals = firstList(details.rental_items, record.rental_items);
  addSection(sections, t(b('Opbouw', 'Event setup')), [
    row(t(b('Service', 'Service type')), join(tasks)),
    row(t(b('Binnen of buiten', 'Indoor or outdoor')), named(field(record, 'indoor_outdoor'), lang, options.settings)),
    row(t(b('Venue', 'Venue')), named(field(record, 'venue_type'), lang, options.venueTypes)),
    row(t(b('Levering', 'Delivery or service')), named(fulfilment, lang, options.vendorFulfilments.length ? options.vendorFulfilments : options.fulfilments)),
    row(fulfilment === 'pickup' ? t(b('Ophaaltijd', 'Pickup time')) : t(b('Bezorgtijd', 'Delivery time')), fulfilment === 'pickup' || fulfilment === 'delivery' ? handover : ''),
  ]);
  addSection(sections, t(b('Menukeuze', 'Menu preferences')), [
    row(t(b('Keukenregio', 'Cuisine region')), named(field(record, 'cuisine_region'), lang, options.cuisineRegions)),
    row(t(b('Keuken', 'Cuisine')), hasCuisine ? join([...cuisines.map((item) => named(item, lang, options.cuisines)), named(field(record, 'cuisine_style'), lang, options.cuisineStyles)]) : ''),
    row(t(b('Serveren', 'Serving style')), hasCuisine ? named(field(record, 'serving_format'), lang, options.formats) : ''),
    row(t(b('Dieetvoorkeur', 'Dietary preference')), hasCuisine ? join(list(record.dietary ?? details.dietary).map((item) => dietName(item, lang)).filter((item) => !/^\d+$/.test(item))) : ''),
    row(t(b('Drank', 'Drinks')), drinks.length ? join(drinks.map((code) => named(code, lang, options.drinkOfferings))) : drinksLine(details, record, lang, t)),
    row(t(b('Diensten', 'Services')), join(offerServices.map((code) => named(code, lang, options.serviceOfferings)))),
    row(t(b('Verhuur', 'Rental')), join(rentals.map((code) => named(code, lang, options.rentalItems)))),
  ]);
  if (hasCuisine) {
    addSection(sections, t(b('Gerechten', 'Menu selection')), dishRows(details.counts ?? record.counts, lang));
    addSection(sections, t(b('Dieet en allergieën', 'Dietary requirements')), [
      row(t(b('Halal', 'Halal')), flag(details.halal ?? record.halal, t(b('Ja', 'Yes')))),
      row(t(b('Vegan', 'Vegan')), flag(details.vegan ?? record.vegan, t(b('Ja', 'Yes')))),
      row(t(b('Notities', 'Notes')), field(record, 'diet_notes')),
      row(t(b('Allergieën', 'Allergies')), field(record, 'allergies') || description.allergies),
      row(t(b('Vermijden', 'Foods to avoid')), field(record, 'forbidden_ingredients', 'forbidden') || description.avoid),
    ]);
  }
  addSection(sections, t(b('Locatievoorzieningen', 'Venue facilities')), [
    row(t(b('Servies', 'Tableware')), named(field(record, 'tableware'), lang, options.ware)),
    row(t(b('Borden', 'Plates')), flag(details.plates ?? record.plates, t(b('Ja', 'Yes')))),
    row(t(b('Bestek', 'Cutlery')), flag(details.cutlery ?? record.cutlery, t(b('Ja', 'Yes')))),
    row(t(b('Glazen', 'Glasses')), flag(details.glasses ?? record.glasses, t(b('Ja', 'Yes')))),
    row(t(b('Bediening', 'Staff')), flag(details.staff ?? record.staff, t(b('Ja', 'Yes')))),
    row(t(b('Warmhouden', 'Warming')), flag(details.warming ?? record.warming, t(b('Ja', 'Yes')))),
    row(t(b('Budget', 'Budget')), budgetLabel(record.budget_total_cents ?? details.budget_total_cents)),
  ]);
  if (description.notes) sections.push({ title: t(b('Extra notities', 'Additional notes')), rows: [], note: description.notes });
  return sections;
}

function row(label: string, value: string) {
  return value.trim() ? { label, value: value.trim() } : null;
}

function addSection(sections: { title: string; rows: { label: string; value: string }[]; note?: string }[], title: string, rows: ({ label: string; value: string } | null)[]) {
  const clean = rows.filter((item): item is { label: string; value: string } => Boolean(item));
  if (clean.length > 0) sections.push({ title, rows: clean });
}

function join(values: string[]) {
  return [...new Set(values.map((item) => item.trim()).filter((item) => item && !/^\d+$/.test(item)))].join(', ');
}

function detailsOf(record: ApiRecord): ApiRecord {
  const value = record.details;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as ApiRecord;
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value as ApiRecord : {};
}

function field(record: ApiRecord, ...keys: string[]) {
  return text(record, ...keys) || text(detailsOf(record), ...keys);
}

function text(record: ApiRecord | undefined, ...keys: string[]) {
  if (!record) return '';
  for (const key of keys) {
    if (HIDDEN.has(key)) continue;
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function list(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'string' || typeof item === 'number' ? String(item).trim() : '')).filter(Boolean);
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) return list(parsed);
  } catch {
    /* plain text */
  }
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

function prettyDate(value: string, lang: Lang) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat(lang === 'nl' ? 'nl-NL' : lang === 'ar' ? 'ar' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function clock(value: string, lang: Lang) {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date();
  date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return new Intl.DateTimeFormat(lang === 'nl' ? 'nl-NL' : lang === 'ar' ? 'ar' : 'en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
}

function timeRange(record: ApiRecord, lang: Lang) {
  const fulfilment = field(record, 'fulfilment');
  const handover = field(record, 'handover_time');
  if ((fulfilment === 'pickup' || fulfilment === 'delivery') && handover) return clock(handover, lang);
  const start = field(record, 'start_time');
  const end = field(record, 'end_time');
  if (start && end) return `${clock(start, lang)} – ${clock(end, lang)}`;
  return start ? clock(start, lang) : end ? clock(end, lang) : handover ? clock(handover, lang) : '';
}

function guestLabel(value: unknown, lang: Lang) {
  const count = Number(value);
  if (!Number.isFinite(count) || count <= 0) return '';
  if (lang === 'nl') return `${count} personen`;
  if (lang === 'ar') return `${count} ضيوف`;
  return `${count} guests`;
}

function flexibilityLabel(value: unknown, t: (value: { nl: string; en: string }) => string) {
  if (value == null || value === '') return '';
  const flexible = value === true || value === 1 || value === '1' || value === 'true';
  return flexible ? t(b('Flexibele datum', 'Flexible date')) : t(b('Vaste datum', 'Fixed date'));
}

function named(value: string, lang: Lang, options?: { value: string; label: { nl: string; en: string } }[]) {
  if (!value) return '';
  if (options?.some((item) => item.value === value)) return labelOf(options, value, lang);
  return readable(value);
}

function taskName(value: string, lang: Lang) {
  const task = currentAppOptions().tasks.find((item) => item.key === value);
  return task ? optionText(task.label, lang) : readable(value);
}

function dietName(value: string, lang: Lang) {
  const options = currentAppOptions();
  if (value.startsWith('vegetarian:')) {
    const code = value.split(':')[1] ?? '';
    const item = options.vegetarians.find((entry) => entry.value === code);
    const summary = lang === 'nl' ? item?.meta?.summary_nl : lang === 'en' ? item?.meta?.summary_en : item?.meta?.summary_ar;
    return summary || (item ? optionText(item.label, lang) : readable(value));
  }
  if (options.yesNo.some((item) => item.value === value)) return labelOf(options.yesNo, value, lang);
  return readable(value);
}

function dishRows(value: unknown, lang: Lang) {
  const counts = typeof value === 'string' ? parsedObject(value) : value;
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) return [];
  const record = counts as Record<string, unknown>;
  return currentAppOptions().counts.flatMap((item) => {
    const count = Number(record[item.key]);
    if (!Number.isFinite(count) || count <= 0) return [];
    return [{ label: optionText(item.label, lang), value: String(count) }];
  });
}

function drinksLine(details: ApiRecord, record: ApiRecord, lang: Lang, t: (value: { nl: string; en: string }) => string) {
  const drinks = details.drinks ?? record.drinks;
  if (drinks !== 'yes' && drinks !== true) return '';
  const kind = field(record, 'drink_type');
  const quantity = field(record, 'drink_quantity');
  const drinkTypes = currentAppOptions().drinkTypes;
  const label = drinkTypes.some((item) => item.value === kind) ? labelOf(drinkTypes, kind, lang) : '';
  return [t(b('Drank', 'Drinks')), label, quantity].filter(Boolean).join(' · ');
}

function flag(value: unknown, label: string) {
  return value === 'yes' || value === true || value === 1 || value === '1' ? label : '';
}

function budgetLabel(value: unknown) {
  const cents = Number(value);
  if (!Number.isFinite(cents) || cents <= 0) return '';
  return euro(cents);
}

function splitDescription(value: string) {
  const lines = value.split('\n').map((line) => line.trim()).filter(Boolean);
  const allergies = lines.find((line) => /^allerg/i.test(line))?.replace(/^allerg(?:y|ies)?\s*:\s*/i, '') ?? '';
  const avoid = lines.find((line) => /^avoid\b/i.test(line))?.replace(/^avoid\s*:\s*/i, '') ?? '';
  const notes = lines.filter((line) => !/^allerg/i.test(line) && !/^avoid\b/i.test(line)).join('\n');
  return { allergies, avoid, notes };
}

function parsedObject(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function readable(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  stack: { flexDirection: 'column', gap: 4 },
  stackText: { flex: 0 },
  stackValue: { flex: 0, textAlign: 'left' },
  label: { flex: 1, color: palette.muted },
  value: { flex: 1, fontWeight: '600', color: palette.ink, textAlign: 'right' },
  line: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 2 },
  lineLabel: { flex: 1, color: palette.muted, fontWeight: '500' },
  lineValue: { flex: 1, color: palette.ink, fontWeight: '500', textAlign: 'right' },
  note: { color: palette.inkSecondary, fontWeight: '500', paddingTop: 8 },
});
