import { market } from '@/components/MarketDesign';
import { router, useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { shallowEqual, useDispatch } from 'react-redux';

import { API_ENABLED, api, customerApi, useGetRequestsQuery } from '@/api';
import { useApp as useSession } from '@/state/store';
import { useAppSelector } from '@/store';
import { rowsOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { isPastRequest, readableStatus, requestDate, requestGuestLabel, requestReference, requestStatus, requestTitle } from '@/components/RequestBrief';
import { euro } from '@/data/format';
import { Badge } from '@/flow2/components/Badge';
import { Button } from '@/flow2/components/Button';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Notice } from '@/flow2/components/Notice';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useLoginGate } from '@/hooks/use-login-gate';
import { leading, useType } from '@/hooks/use-type';

export default function RequestsScreen() {
  const { t, resetDraft } = useApp();
  const { requireLogin, gate } = useLoginGate();
  const { session, restored } = useSession();
  const focused = useIsFocused();
  const enabled = focused && API_ENABLED && restored && session.signedIn && session.mode === 'customer';
  const requestsQuery = useGetRequestsQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  const dispatch = useDispatch();
  const type = useType();
  const [selected, setSelected] = useState<'pending' | 'answered' | null>(null);
  const requests = useMemo(() => rowsOf(requestsQuery.data)
    .filter((row) => String(row.status ?? '').toLowerCase() !== 'draft')
    .map((request) => {
      const id = String(request.request_id ?? request.id ?? '');
      return { request, id, select: customerApi.endpoints.getProposals.select(id) };
    }), [requestsQuery.data]);
  const results = useAppSelector((state) => requests.map(({ select }) => select(state)), shallowEqual);
  type RequestRow = { request: ApiRecord; id: string; proposals: ApiRecord[] };
  const pending: RequestRow[] = [];
  const answered: RequestRow[] = [];
  let loading = false;
  let failed = false;
  for (const [index, { request, id }] of requests.entries()) {
    const result = results[index];
    if (!id || result.isError) failed = true;
    if (result.data === undefined) {
      if (id && !result.isError) loading = true;
      continue;
    }
    const proposals = rowsOf(result.data);
    const group = proposals.length ? answered : pending;
    group.push({ request, id, proposals });
  }
  const view = selected ?? (!answered.length || pending.length || loading ? 'pending' : 'answered');
  const shown = view === 'pending' ? pending : answered;
  const labelStyle = { fontSize: type.caption, lineHeight: leading(type.caption, 4) };
  const refresh = () => {
    void requestsQuery.refetch();
    dispatch(api.util.invalidateTags(['Proposal']));
  };
  const createRequest = () => requireLogin('/customer/request', () => {
    resetDraft();
    router.push({ pathname: '/customer/request', params: { fresh: String(Date.now()) } });
  });

  return (
    <Screen
      loading={requestsQuery.isLoading}
      refreshing={requestsQuery.isFetching && !requestsQuery.isLoading}
      onRefresh={enabled ? refresh : undefined}
      canvas={palette.bg}
      header={<Header title={t(b('Mijn aanvragen', 'My requests'))} subtitle={t(b('Volg uitnodigingen, voorstellen en deadlines.', 'Track invitations, proposals and deadlines.'))} back />}>
      {gate}
      {enabled && requests.map(({ id }) => id ? <ProposalSubscription key={id} id={id} /> : null)}
      <View style={styles.switcher}>
        <Button label={`${t(b('In afwachting', 'Pending'))} (${pending.length})`} variant={view === 'pending' ? 'primary' : 'secondary'} onPress={() => setSelected('pending')} style={styles.switchButton} labelStyle={labelStyle} />
        <Button label={`${t(b('Beantwoord', 'Answered'))} (${answered.length})`} variant={view === 'answered' ? 'primary' : 'secondary'} onPress={() => setSelected('answered')} style={styles.switchButton} labelStyle={labelStyle} />
      </View>
      {failed ? <Notice tone="error" body={t(b('Niet alle voorstellen zijn geladen. Trek omlaag om opnieuw te proberen.', 'Some proposals could not be loaded. Pull down to retry.'))} /> : null}
      {loading ? <Text style={styles.meta}>{t(b('Voorstellen laden…', 'Loading proposals…'))}</Text> : null}
      {!API_ENABLED ? <EmptyState icon="doc" title={t(b('API niet beschikbaar', 'API unavailable'))} body={t(b('Configureer de API om aanvragen te laden.', 'Configure the API to load requests.'))} /> : requestsQuery.isError ? (
        <View style={styles.loadError}>
          <Notice tone="error" title={t(b('Aanvragen niet geladen', 'Requests could not be loaded'))} body={t(b('Controleer je verbinding en probeer het opnieuw.', 'Check your connection and try again.'))} />
          <Button label={t(b('Opnieuw proberen', 'Try again'))} variant="secondary" onPress={() => { void requestsQuery.refetch(); }} />
        </View>
      ) : requests.length === 0 ? (
        <EmptyState
          icon="party"
          title={t(b('Nog geen aanvragen', 'No requests yet'))}
          body={t(b('Start een aanvraag en ontvang voorstellen van passende cateraars.', 'Create a request and receive proposals from matching caterers.'))}
          action={t(b('Nieuwe aanvraag', 'Create request'))}
          onAction={createRequest}
        />
      ) : !shown.length && !loading && !failed ? (
        <EmptyState icon="party"
          title={view === 'pending' ? t(b('Geen openstaande aanvragen', 'No pending requests')) : t(b('Nog geen antwoorden', 'No answers yet'))}
          body={view === 'pending' ? t(b('Aanvragen zonder voorstel verschijnen hier.', 'Requests without a proposal appear here.')) : t(b('Zodra je een voorstel ontvangt, verschijnt de aanvraag hier.', 'Requests appear here when you receive a proposal.'))}
        />
      ) : shown.map(({ request, id, proposals }) => <RequestItem key={id} request={request} proposals={proposals} />)}
    </Screen>
  );
}

// Keep both groups subscribed so changing tabs never loses counts or triggers extra fetches.
function ProposalSubscription({ id }: { id: string }) {
  customerApi.endpoints.getProposals.useQuerySubscription(id, { refetchOnMountOrArgChange: true });
  return null;
}

function RequestItem({ request, proposals }: { request: ApiRecord; proposals: ApiRecord[] }) {
  const { t, lang } = useApp();
  useAppOptions();
  const type = useType();
  const [open, setOpen] = useState(false);
  const requestId = String(request.request_id ?? request.id ?? '');
  const statusKey = String(request.status ?? '').toLowerCase();
  const status = requestStatus(statusKey);
  const title = requestTitle(request, lang);
  const past = isPastRequest(statusKey);
  const visible = open || proposals.length <= 2 ? proposals : proposals.slice(0, 2);
  return (
    <View style={[styles.card, market.panel]}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/customer/request/${requestId}` as never)} style={styles.overview}>
        <View style={styles.iconBox}><Icon name={eventIcon(request)} color={palette.accentDark} size={16} /></View>
        <View style={styles.overviewCopy}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { fontSize: type.cardTitle, lineHeight: leading(type.cardTitle, 4) }]} numberOfLines={2}>{title}</Text>
            {status ? <Badge label={t(status)} tone={status.tone} /> : statusKey ? <Badge label={readableStatus(statusKey)} /> : null}
          </View>
          <Text style={[styles.meta, { fontSize: type.caption }]}>{requestReference(request, requestId)}</Text>
          <Text style={[styles.meta, { fontSize: type.caption, lineHeight: leading(type.caption, 4) }]}>{[requestDate(value(request, 'event_date', 'date'), lang), requestGuestLabel(request.guest_count ?? request.guests, lang), value(request, 'city')].filter(Boolean).join(' · ')}</Text>
          <Text style={[styles.count, { fontSize: type.caption }]}>{proposalCount(proposals.length, past, t)}</Text>
          <Text style={[styles.link, { fontSize: type.caption }]}>{t(b('Details bekijken', 'View details'))}</Text>
        </View>
      </Pressable>
      <View style={styles.proposals}>
        <Text style={[styles.proposalHeading, { fontSize: type.caption }]}>{t(b('Ontvangen voorstellen', 'Received proposals'))}</Text>
        {proposals.length === 0 ? (
          <Text style={[styles.meta, { fontSize: type.secondary, lineHeight: leading(type.secondary, 5) }]}>{emptyProposals(statusKey, t)}</Text>
        ) : visible.map((proposal, index) => {
          const proposalId = String(proposal.proposal_id ?? proposal.id ?? '');
          const providerId = value(proposal, 'provider_id', 'vendor_id');
          const providerName = value(proposal, 'provider_name', 'business_name', 'name') || t(b('Voorstel', 'Proposal'));
          const proposalStatus = requestStatus(String(proposal.status ?? '').toLowerCase());
          const canReview = eventHasPassed(value(request, 'event_date', 'date')) && continuedWith(request, proposal, providerId) && !alreadyReviewed(proposal);
          const photo = value(proposal, 'photo', 'logo', 'image', 'avatar');
          return (
            <View key={proposalId || index} style={styles.proposal}>
              <Pressable accessibilityRole="button" disabled={!proposalId} onPress={() => router.push(`/customer/proposal/${proposalId}` as never)} style={styles.proposalRow}>
                {photo.startsWith('http') || photo.startsWith('data:image') ? <Image source={{ uri: photo }} style={styles.avatar} /> : <View style={styles.avatar}><Text style={styles.initials}>{initials(providerName)}</Text></View>}
                <View style={styles.proposalCopy}>
                  <Text style={[styles.proposalName, { fontSize: type.body }]} numberOfLines={1}>{providerName}</Text>
                  <Text style={[styles.meta, { fontSize: type.caption }]} numberOfLines={2}>{[proposalPrice(proposal), availabilityLabel(proposal, t)].filter(Boolean).join(' · ')}</Text>
                  {proposalStatus ? <Badge label={t(proposalStatus)} tone={proposalStatus.tone} /> : null}
                </View>
                <Icon name="chevron" color={palette.muted} size={16} />
              </Pressable>
              {canReview && providerId ? <Button label={t(b('Schrijf een review', 'Write a review'))} variant="outline" onPress={() => router.push({ pathname: '/customer/review', params: { providerId, requestId, providerName } })} style={styles.review} /> : null}
            </View>
          );
        })}
        {proposals.length > 2 ? (
          <Pressable accessibilityRole="button" onPress={() => setOpen((current) => !current)} style={styles.more}>
            <Text style={[styles.link, { fontSize: type.caption }]}>{open ? t(b('Minder tonen', 'Show less')) : t(b(`${proposals.length - 2} meer tonen`, `Show ${proposals.length - 2} more`))}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function proposalCount(count: number, past: boolean, t: (value: { nl: string; en: string }) => string) {
  if (count === 0) return past ? t(b('Geen voorstellen', 'No proposals')) : t(b('Nog geen voorstellen', 'No proposals yet'));
  return count === 1 ? t(b('1 voorstel', '1 proposal')) : t(b(`${count} voorstellen`, `${count} proposals`));
}

function emptyProposals(status: string, t: (value: { nl: string; en: string }) => string) {
  if (isPastRequest(status)) return t(b('Voor deze aanvraag zijn geen voorstellen ontvangen.', 'No proposals were received for this request.'));
  return t(b('Wachten op voorstellen van cateraars.', 'Waiting for proposals from caterers.'));
}

function eventIcon(request: ApiRecord): IconName {
  const type = String(request.event_type ?? request.occasion ?? '').toLowerCase();
  if (type.includes('wedding')) return 'heart';
  if (type.includes('business')) return 'store';
  return 'party';
}

function availabilityLabel(proposal: ApiRecord, t: (value: { nl: string; en: string }) => string) {
  const value = String(proposal.availability ?? proposal.availability_status ?? '').toLowerCase();
  if (value === 'available') return t(b('Beschikbaar', 'Available'));
  if (value === 'partial') return t(b('Deels beschikbaar', 'Partly available'));
  if (value === 'maybe') return t(b('Nog nakijken', 'Need to check'));
  if (value === 'unavailable') return t(b('Niet beschikbaar', 'Unavailable'));
  return '';
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'C';
}

function value(row: ApiRecord, ...keys: string[]) { for (const key of keys) { const item = row[key]; if (typeof item === 'string' || typeof item === 'number') return String(item); } return ''; }

function proposalPrice(proposal: ApiRecord) {
  const cents = Number(proposal.total_cents ?? proposal.price_cents ?? proposal.amount_cents);
  if (!Number.isFinite(cents) || cents <= 0) return '';
  return euro(cents);
}

function eventHasPassed(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return false;
  const event = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return event.getTime() < today.getTime();
}

function isOn(value: unknown) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function continuedWith(request: ApiRecord, proposal: ApiRecord, providerId: string) {
  if (isOn(proposal.contact_released) || isOn(proposal.continued)) return true;
  const status = String(proposal.status ?? '').toLowerCase();
  if (['continued', 'contact', 'contact_released', 'released'].includes(status)) return true;
  const ids = request.contact_provider_ids ?? request.released_provider_ids;
  return Array.isArray(ids) && ids.map(String).includes(providerId);
}

function alreadyReviewed(proposal: ApiRecord) {
  return isOn(proposal.reviewed) || Boolean(value(proposal, 'review_id'));
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', gap: 8 },
  switchButton: { flex: 1, minHeight: 40, paddingHorizontal: 8 },
  loadError: { gap: spacing.md },
  card: { borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' },
  overview: { backgroundColor: palette.surfaceRaised, flexDirection: 'row', gap: spacing.md, padding: spacing.lg },
  iconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.line },
  overviewCopy: { flex: 1, minWidth: 0, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  title: { flex: 1, color: palette.ink, fontWeight: '800' },
  meta: { color: palette.muted, fontWeight: '400' },
  count: { color: palette.inkSecondary, fontWeight: '500', marginTop: 2 },
  link: { color: palette.accentDark, fontWeight: '600' },
  proposals: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  proposalHeading: { color: palette.inkSecondary, fontWeight: '600', marginTop: spacing.sm },
  proposal: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  proposalRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.well, alignItems: 'center', justifyContent: 'center' },
  initials: { color: palette.accentDark, fontWeight: '700' },
  proposalCopy: { flex: 1, minWidth: 0, gap: 2 },
  proposalName: { color: palette.ink, fontWeight: '600' },
  review: { minHeight: 40 },
  more: { minHeight: 36, justifyContent: 'center' },
});
