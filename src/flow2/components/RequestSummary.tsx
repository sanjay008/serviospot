import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/flow2/components/Card';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { palette } from '@/flow2/constants/theme';
import { dateLong, money, pluralGuests } from '@/flow2/data/format';
import { useAppOptions } from '@/flow2/data/appOptions';
import { b, labelOf, optionText } from '@/flow2/data/options';
import type { RequestDraft } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

function Row({ label, value }: { label: string; value: string }) {
  const type = useType();
  const stack = String(value ?? '').length > 24 || label.length > 24;
  return (
    <View style={[styles.row, stack && { flexDirection: 'column', gap: 5 }]}>
      <Text style={[styles.label, stack && { flex: 0 }, { fontSize: type.secondary }]}>{label}</Text>
      <Text style={[styles.value, stack && { flex: 0, textAlign: 'auto' }, { fontSize: type.secondary }]}>{value}</Text>
    </View>
  );
}

export function RequestSummary({ request, hideFood = false }: { request: RequestDraft; hideFood?: boolean }) {
  const { t, lang } = useApp();
  const lists = useAppOptions();
  const yesNo = (value: 'yes' | 'no') => labelOf(lists.yesNo, value, lang);
  const vegetarian = lists.vegetarians.find((item) => item.value === request.vegetarian);
  const vegetarianLabel = (lang === 'nl' ? vegetarian?.meta?.summary_nl : lang === 'en' ? vegetarian?.meta?.summary_en : vegetarian?.meta?.summary_ar) || labelOf(lists.vegetarians, request.vegetarian, lang);
  const visibleCounts = lists.counts.filter((field) => request.counts[field.key] > 0);
  const enabledTasks = lists.tasks.filter((task) => request.tasks[task.key] === 'yes');

  return (
    <View style={styles.wrap}>
      <Card>
        <SectionTitle title={t(b('Evenement en locatie', 'Event and location'))} />
        <Row label={t(b('Evenementnaam', 'Event name'))} value={request.eventName || '—'} />
        <Row label={t(b('Aantal personen', 'Guests'))} value={pluralGuests(request.guests, lang)} />
        <Row label={t(b('Datum', 'Date'))} value={dateLong(request.date, lang)} />
        {request.address ? <Row label={t(b('Adres', 'Address'))} value={request.address} /> : null}
        <Row label={t(b('Stad', 'City'))} value={`${request.city} ${request.postcode}`} />
        <Row label={t(b('Locatie', 'Location'))} value={request.venueType === 'venue' ? request.venueName || labelOf(lists.venueTypes, 'venue', lang) : labelOf(lists.venueTypes, request.venueType, lang)} />
        <Row label={t(b('Binnen / buiten', 'Indoor / outdoor'))} value={labelOf(lists.settings, request.setting, lang)} />
        <Row label={t(b('Gelegenheid', 'Occasion'))} value={labelOf(lists.occasions, request.occasion, lang)} />
      </Card>

      <Card>
        <SectionTitle title={t(b('Cateringperiode', 'Catering period'))} />
        <Row label={t(b('Catering start / einde', 'Catering start / end'))} value={`${request.start || '19:00'} - ${request.end || '22:00'}`} />
        <Row label={t(b('Bezorgen, ophalen of service', 'Pickup, delivery or service'))} value={labelOf(lists.fulfilments, request.fulfilment, lang)} />
        {request.staff === 'no' ? <Row label={t(b('Bezorg- / ophaaltijd', 'Delivery / pickup time'))} value={request.handoverTime} /> : null}
      </Card>

      {hideFood ? null : (
      <Card>
        <SectionTitle title={t(b('Keuken en gerechten', 'Cuisine and dishes'))} subtitle={`${lists.counts.reduce((sum, field) => sum + Number(request.counts[field.key] || 0), 0)} ${t(b('verschillende gerechten', 'distinct dishes'))}`} />
        <Row label={t(b('Keukenregio', 'Cuisine region'))} value={labelOf(lists.cuisineRegions, request.cuisineRegion, lang)} />
        <Row label={t(b('Keuken', 'Cuisine'))} value={labelOf(lists.cuisineRegions.flatMap((region) => region.cuisines), request.cuisine, lang)} />
        <Row label={t(b('Vegetarisch', 'Vegetarian'))} value={vegetarianLabel} />
        <Row label={t(b('Serveervorm', 'Serving format'))} value={labelOf(lists.formats, request.format, lang)} />
        {visibleCounts.map((field) => (
          <Row key={field.key} label={optionText(field.label, lang)} value={String(request.counts[field.key])} />
        ))}
      </Card>
      )}

      <Card>
        <SectionTitle title={t(b('Bediening, taken en materialen', 'Staff, tasks and equipment'))} />
        <Row label={t(b('Bediening', 'Staff'))} value={yesNo(request.staff)} />
        {enabledTasks.length ? <Row label={t(b('Taken', 'Tasks'))} value={enabledTasks.map((task) => optionText(task.label, lang)).join(', ')} /> : null}
        <Row label={t(b('Servies', 'Tableware'))} value={labelOf(lists.ware, request.ware, lang)} />
        {request.ware !== 'own' ? <Row label={t(b('Borden / bestek / glazen', 'Plates / cutlery / glasses'))} value={`${yesNo(request.plates)} / ${yesNo(request.cutlery)} / ${yesNo(request.glasses)}`} /> : null}
        <Row label={t(b('Warmhoudbakken', 'Warming trays'))} value={yesNo(request.warm)} />
      </Card>

      <Card>
        <SectionTitle title={t(b('Extra wensen en dieet', 'Extra wishes and diet'))} />
        <Row label={t(b('Drank', 'Drinks'))} value={(request.requestedDrinks ?? []).length ? (request.requestedDrinks ?? []).map((code) => labelOf(lists.drinkOfferings, code, lang)).join(', ') : yesNo(request.drinks)} />
        {(request.requestedServices ?? []).length ? <Row label={t(b('Diensten', 'Services'))} value={(request.requestedServices ?? []).map((code) => labelOf(lists.serviceOfferings, code, lang)).join(', ')} /> : null}
        {(request.requestedRentals ?? []).length ? <Row label={t(b('Verhuur', 'Rental'))} value={(request.requestedRentals ?? []).map((code) => labelOf(lists.rentalItems, code, lang)).join(', ')} /> : null}
        {hideFood ? null : <Row label={t(b('Halal vereist', 'Halal required'))} value={yesNo(request.halal)} />}
        {hideFood ? null : <Row label={t(b('Veganistische opties', 'Vegan options'))} value={yesNo(request.vegan)} />}
        {hideFood ? null : <Row label={t(b('Allergieën', 'Allergies'))} value={request.allergies || t(b('Geen opgegeven', 'None given'))} />}
        {hideFood ? null : <Row label={t(b('Verboden ingrediënten', 'Forbidden ingredients'))} value={request.forbidden || t(b('Geen', 'None'))} />}
        <Row label={t(b('Budget (incl. btw)', 'Budget (incl. VAT)'))} value={request.budget > 0 ? money(request.budget, lang) : t(b('Onbekend', 'Unknown'))} />
        {request.comments ? <Row label={t(b('Opmerkingen', 'Comments'))} value={request.comments} /> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  label: { flex: 1, color: palette.muted },
  value: { flex: 1, fontWeight: '600', color: palette.ink, textAlign: 'right' },
});
