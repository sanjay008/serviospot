import { RequestGroups } from '@/components/RequestGroups';
import { RequestListCard } from '@/components/RequestListCard';
import { useRequestHistory } from '@/requests/history';
import { activity, isPackageRequest } from '@/requests/packageRequests';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { shallowEqual, useDispatch } from 'react-redux';

import { API_ENABLED, api, customerApi, useGetRequestsQuery } from '@/api';
import { useApp as useSession } from '@/state/store';
import { useAppSelector } from '@/store';
import { rowsOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { isPastRequest, readableStatus, requestDate, requestGuestLabel, requestReference, requestStatus, requestTitle } from '@/components/RequestBrief';
import { Button } from '@/flow2/components/Button';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Notice } from '@/flow2/components/Notice';
import { Header } from '@/flow2/components/Header';
import { Screen } from '@/flow2/components/Screen';
import { palette, spacing } from '@/flow2/constants/theme';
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
  const requestsQuery = useGetRequestsQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true, pollingInterval: 20000 });
  const { view: group } = useLocalSearchParams<{ view?: string }>();
  const history = useRequestHistory(requestsQuery.currentData ?? [], enabled);
  const dispatch = useDispatch();
  const type = useType();
  const [selected, setSelected] = useState<'pending' | 'answered' | null>(null);
  const requests = useMemo(() => (requestsQuery.currentData ?? [])
    .filter((row) => !isPackageRequest(row) && String(row.status ?? '').toLowerCase() !== 'draft')
    .map((request) => {
      const id = String(request.request_id ?? request.id ?? '');
      return { request, id, select: customerApi.endpoints.getProposals.select(id) };
    }), [requestsQuery.currentData]);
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
  const unread = ({ request, id }: RequestRow) => history.unread(request, 'request:' + id);
  const shown = (view === 'pending' ? pending : answered).sort((a, b) =>
    Number(unread(b)) - Number(unread(a)) || activity(b.request) - activity(a.request));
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
      header={<Header title={t(b('Mijn aanvragen', 'My requests'))} subtitle={group === 'packages' ? undefined : t(b('Volg uitnodigingen, voorstellen en deadlines.', 'Track invitations, proposals and deadlines.'))} back />}>
      {gate}
      {enabled && requests.map(({ id }) => id ? <ProposalSubscription key={id} id={id} /> : null)}
      <RequestGroups packages={history.packages} selected={group === 'packages'} failed={requestsQuery.isError}>
        <View style={styles.switcher}>
          <Button label={`${t(b('In afwachting', 'Pending'))} (${pending.length})`} variant={view === 'pending' ? 'primary' : 'secondary'} onPress={() => setSelected('pending')} style={styles.switchButton} labelStyle={labelStyle} />
          <Button label={`${t(b('Beantwoord', 'Answered'))} (${answered.length})`} variant={view === 'answered' ? 'primary' : 'secondary'} onPress={() => setSelected('answered')} style={styles.switchButton} labelStyle={labelStyle} />
        </View>
        {failed ? <Notice tone="error" body={t(b('Niet alle voorstellen zijn geladen. Trek omlaag om opnieuw te proberen.', 'Some proposals could not be loaded. Pull down to retry.'))} /> : null}
        {loading ? <Text style={styles.meta}>{t(b('Voorstellen laden…', 'Loading proposals…'))}</Text> : null}
        {!API_ENABLED ? <EmptyState icon="doc" title={t(b('API niet beschikbaar', 'API unavailable'))} body={t(b('Configureer de API om aanvragen te laden.', 'Configure the API to load requests.'))} /> : requestsQuery.isError && !requestsQuery.isFetching && requestsQuery.data == null ? (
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
        ) : shown.map(({ request, id, proposals }) => <RequestItem key={id} request={request} proposals={proposals} answered={view === 'answered'} unread={history.unread(request, 'request:' + id)} onRead={() => history.mark(request, 'request:' + id)} />)}
      </RequestGroups>
    </Screen>
  );
}

// Keep both groups subscribed so changing tabs never loses counts or triggers extra fetches.
function ProposalSubscription({ id }: { id: string }) {
  customerApi.endpoints.getProposals.useQuerySubscription(id, { refetchOnMountOrArgChange: true });
  return null;
}

function RequestItem({ request, proposals, answered, unread, onRead }: { request: ApiRecord; proposals: ApiRecord[]; answered: boolean; unread: boolean; onRead: () => void }) {
  const { t, lang } = useApp();
  useAppOptions();
  const requestId = String(request.request_id ?? request.id ?? '');
  const statusKey = String(request.status ?? '').toLowerCase();
  const status = requestStatus(statusKey);
  const title = requestTitle(request, lang);
  const past = isPastRequest(statusKey);
  const count = proposalCount(proposals.length, past, t);
  const meta = [requestReference(request, requestId), requestDate(value(request, 'event_date', 'date'), lang), requestGuestLabel(request.guest_count ?? request.guests, lang), value(request, 'city')].filter(Boolean).join(' · ');
  const statusLabel = status ? t(status) : statusKey ? readableStatus(statusKey) : '';
  return (
    <RequestListCard
      title={title}
      trailing={count}
      meta={meta}
      status={statusLabel}
      statusTone={status?.tone ?? 'accent'}
      unread={unread}
      unreadLabel={t(b('Ongelezen', 'Unread'))}
      onPress={() => {
        onRead();
        if (answered || proposals.length) {
          router.push({ pathname: '/customer/request/[id]', params: { id: requestId, view: 'proposals' } } as never);
          return;
        }
        router.push(`/customer/request/${requestId}` as never);
      }}
    />
  );
}

function proposalCount(count: number, past: boolean, t: (value: { nl: string; en: string }) => string) {
  if (count === 0) return past ? t(b('Geen voorstellen', 'No proposals')) : t(b('Nog geen voorstellen', 'No proposals yet'));
  return count === 1 ? t(b('1 voorstel', '1 proposal')) : t(b(`${count} voorstellen`, `${count} proposals`));
}

function value(row: ApiRecord, ...keys: string[]) { for (const key of keys) { const item = row[key]; if (typeof item === 'string' || typeof item === 'number') return String(item); } return ''; }

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', gap: 8 },
  switchButton: { flex: 1, minHeight: 40, paddingHorizontal: 8 },
  loadError: { gap: spacing.md },
  meta: { color: palette.muted, fontWeight: '600' },
});
