import { market } from '@/components/MarketDesign';
import { currentLanguage } from '@/localization/i18n';
import { phrase } from '@/localization/phrase';
import { useUiText } from '@/localization/useUiText';
import { router, useLocalSearchParams } from 'expo-router';
import { useContext, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useDispatch } from 'react-redux';

import { API_ENABLED, api, type ApiRecord, useGetLeadsQuery, useGetProposalQuery, useGetVendorDashboardQuery, useGetVendorProfileQuery, useWithdrawProposalMutation } from '@/api';
import { leadResponseAccess, leadCustomerName, recordOf, rowsOf, textOf } from '@/api/mappers';
import { isUpgradeRequired, planFeaturesOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { PreviewServices, readableStatus, requestStatus, requestDate, requestGuestLabel, requestRecord, requestReference, requestTitle } from '@/components/RequestBrief';
import { euro } from '@/data/format';
import { Badge } from '@/flow2/components/Badge';
import { Button } from '@/flow2/components/Button';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { FloatingBarHeight } from '@/hooks/use-tab-bar-style';
import { palette } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { b } from '@/flow2/data/options';
import type { Lang } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

export default function VendorLeadsScreen() {
  const ui = useUiText();
  const { t, lang } = useApp();
  const tx = (en: string) => t({ en, nl: en });
  const { session, restored } = useSession();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const { view: routeView } = useLocalSearchParams<{ view?: string | string[] }>();
  const requestedView = Array.isArray(routeView) ? routeView[0] : routeView;
  const view = requestedView === 'proposals' ? 'proposals' : 'requests';
  const query = useGetLeadsQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  const sentQuery = useGetLeadsQuery('sent', { skip: !enabled });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const features = planFeaturesOf(profileQuery.data, dashboardQuery.data, query.data);
  const leadsLocked = (features.present && !features.leadsEnabled) || isUpgradeRequired(query.data) || isUpgradeRequired(query.error);
  // Request contact is paused for now.
  // const releases = useGetContactReleasesQuery(undefined, { skip: !enabled || view !== 'proposals' });
  // const [getContactRelease, contactResult] = useGetContactReleaseMutation();
  const [withdrawProposal, withdrawState] = useWithdrawProposalMutation();
  // const [contact, setContact] = useState<ApiRecord | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  // const [contactError, setContactError] = useState('');
  const [search, setSearch] = useState('');
  const barHeight = useContext(FloatingBarHeight);
  const [withdrawnRows, setWithdrawnRows] = useState<ApiRecord[]>([]);
  const type = useType();
  const dispatch = useDispatch();
  const leads = rowsOf(query.data);
  const isSent = (lead: ApiRecord) => !!(lead.proposal || lead.proposal_id || ['sent', 'proposal', 'submitted', 'withdrawn'].includes(String(lead.status ?? '').toLowerCase()));
  const incoming = leads.filter((lead) => !isSent(lead));
  const sent = rowsOf(sentQuery.data);
  const withdrawn = new Map(withdrawnRows.map(row => [proposalIdOf(row), row]));
  const sentIds = new Set(sent.map(proposalIdOf));
  const proposals = [
    ...sent.map(row => withdrawn.get(proposalIdOf(row)) ?? row),
    ...withdrawnRows.filter(row => !sentIds.has(proposalIdOf(row))),
  ];
  const proposalCount = sentQuery.data != null ? proposals.length : sentQuery.isLoading ? '…' : leads.filter(isSent).length;
  const term = search.trim().toLowerCase();
  const results = term ? proposals.filter(row =>
    [proposalTitle(row), proposalReference(row)].some(value => value.toLowerCase().includes(term.replace(/^#/, '')))
  ) : proposals;

  const onWithdraw = async (proposalId: string) => {
    if (!enabled || !proposalId) return;
    setNotice('');
    setError('');
    try {
      await withdrawProposal(proposalId).unwrap();
      const row = sent.find((lead) => proposalIdOf(lead) === proposalId);
      if (row) {
        const proposal = row.proposal && typeof row.proposal === 'object' ? row.proposal as ApiRecord : {};
        setWithdrawnRows((current) => [{ ...row, proposal_id: proposalId, proposal: { ...proposal, status: 'withdrawn' }, status: 'withdrawn' }, ...current.filter((lead) => proposalIdOf(lead) !== proposalId)]);
      }
      setNotice(t(b('Voorstel ingetrokken.', 'Proposal withdrawn.')));
      void sentQuery.refetch();
      void query.refetch();
    } catch {
      setError(t(b('Voorstel kon niet worden ingetrokken. Probeer het opnieuw.', 'Could not withdraw this proposal. Please try again.')));
    }
  };

  const refresh = () => {
    const jobs = [query.refetch(), sentQuery.refetch()];
    if (view === 'proposals') {
      dispatch(api.util.invalidateTags(['Proposal']));
    }
    void Promise.all(jobs);
  };

  return (
    <Screen
      scroll={view === 'requests'}
      bottomInset={0}
      loading={enabled && (view === 'proposals' ? sentQuery.isLoading : query.isLoading)}
      refreshing={enabled && (query.isFetching || sentQuery.isFetching) && !(query.isLoading || sentQuery.isLoading)}
      onRefresh={enabled ? refresh : undefined}
      header={<Header title={t(b('Requests', 'Requests'))} subtitle={t(b('Requests and your sent proposals', 'Requests and your sent proposals'))} />}>
      <View style={styles.switcher}>
        <Button label={`${ui('Incoming')} (${incoming.length})`} variant={view === 'requests' ? 'primary' : 'secondary'} onPress={() => router.setParams({ view: 'requests' })} style={styles.switchButton} labelStyle={{ fontSize: type.caption, lineHeight: leading(type.caption, 4) }} />
        <Button label={`${ui('Proposals')} (${proposalCount})`} variant={view === 'proposals' ? 'primary' : 'secondary'} onPress={() => router.setParams({ view: 'proposals' })} style={styles.switchButton} labelStyle={{ fontSize: type.caption, lineHeight: leading(type.caption, 4) }} />
      </View>

      {view === 'requests' ? (
        <>
          {!enabled ? <EmptyState icon="inbox" title={tx('Vendor API unavailable')} body={tx('Sign in as a vendor and enable the API to load server requests.')} /> : null}
          {leadsLocked ? <UpgradePrompt title={ui('Requests')} body={ui('Upgrade your plan to receive customer requests.')} source={query.error && typeof query.error === 'object' && 'payload' in query.error ? query.error.payload : query.data ?? profileQuery.data ?? dashboardQuery.data} /> : null}
          {!leadsLocked && query.isError ? <Notice tone="error" body={ui('Could not load requests. Pull down to try again.')} /> : null}
          {!leadsLocked && query.isSuccess && incoming.length === 0 ? <EmptyState icon="inbox" title={t(b('Geen aanvragen', 'No requests yet'))} body={t(b('Nieuwe klantaanvragen verschijnen hier.', 'New customer requests will appear here.'))} /> : null}
          {!leadsLocked && query.isSuccess ? incoming.map((lead) => <ApiLeadCard key={rowId(lead)} lead={lead} lang={lang} />) : null}
        </>
      ) : (
        <>
          {proposals.length > 0 && (
            <View style={styles.search}>
              <Icon name="search" size={18} color={palette.muted} />
              <TextInput
                accessibilityLabel={ui('Search proposals')}
                placeholder={ui('Search by event or request number')}
                placeholderTextColor={palette.muted}
                style={[styles.searchInput, { fontSize: type.secondary }]}
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
                returnKeyType="search"
              />
              {search ? (
                <Pressable accessibilityRole="button" accessibilityLabel={ui('Clear search')} onPress={() => setSearch('')} hitSlop={10}>
                  <Icon name="close" size={18} color={palette.muted} />
                </Pressable>
              ) : null}
            </View>
          )}
          <FlatList
            key={term}
            style={styles.list}
            data={enabled && sentQuery.isSuccess ? results : []}
            keyExtractor={row => proposalIdOf(row) || rowId(row)}
            initialNumToRender={6}
            windowSize={5}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            refreshing={sentQuery.isFetching && !sentQuery.isLoading}
            onRefresh={enabled ? refresh : undefined}
            contentContainerStyle={{ gap: 10, paddingBottom: barHeight + 10 }}
            ListHeaderComponent={notice || error ? <Notice tone={error ? 'error' : 'success'} body={error || notice} /> : null}
            ListEmptyComponent={
              !enabled ? <EmptyState icon="send" title={tx('Vendor API unavailable')} body={tx('Sign in as a vendor and enable the API to load proposals.')} />
              : sentQuery.isError ? <Notice tone="error" body={ui('Could not load proposals from the server.')} />
              : term ? <EmptyState icon="search" title={ui('No matching proposals')} body={ui('Try another event or request number.')} />
              : <EmptyState icon="send" title={t(b('Nog geen voorstellen', 'No proposals yet'))} body={t(b('Je verzonden voorstellen verschijnen hier.', 'Proposals you send will appear here.'))} />
            }
            renderItem={({ item }) => (
              <SentProposalCard row={item} withdrawing={withdrawState.isLoading} onWithdraw={onWithdraw} />
            )}
          />

          {/* Request contact is paused for now.
          <SectionTitle title={t(b('Vrijgegeven contacten', 'Released contacts'))} />
          {contactError ? <Notice tone="error" body={contactError} /> : null}
          {releases.isError ? <Notice tone="error" body="Could not load released contacts from the server." /> : null}
          {rowsOf(releases.data).map((row, index) => {
            const releaseId = row.contact_release_id ?? row.id;
            const requestId = row.request_id;
            const key = String(releaseId ?? requestId ?? index);
            return (
              <Card key={key}>
                <Text style={[styles.ref, { fontSize: type.secondary }]}>{textOf(row, 'reference', 'request_reference') || `Request ${String(requestId ?? key)}`}</Text>
                <Text style={[styles.metaText, { fontSize: type.caption }]}>{t(b('Contact is available after customer consent.', 'Contact is available after customer consent.'))}</Text>
                <Button
                  label={t(b('Bekijk vrijgegeven contact', 'View released contact'))}
                  variant="secondary"
                  loading={contactResult.isLoading}
                  onPress={async () => {
                    setContactError('');
                    try {
                      const result = await getContactRelease(releaseId !== undefined
                        ? { contact_release_id: releaseId as string | number }
                        : { request_id: requestId as string | number }).unwrap();
                      setContact(result);
                    } catch (cause) {
                      setContact(null);
                      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
                        ? cause.message
                        : 'Could not load this contact.';
                      setContactError(message);
                    }
                  }}
                />
              </Card>
            );
          })}
          {contact ? (
            <Card>
              <Text style={[styles.ref, { fontSize: type.secondary }]}>{textOf(contact, 'name', 'full_name', 'contact_name')}</Text>
              <Text style={[styles.metaText, { fontSize: type.caption }]}>{[textOf(contact, 'email'), textOf(contact, 'phone', 'phone_number')].filter(Boolean).join(' · ')}</Text>
            </Card>
          ) : null}
          {releases.isSuccess && rowsOf(releases.data).length === 0 ? <EmptyState icon="chat" title="No released contacts" body="The server returned no customer contact releases." /> : null}
          */}
        </>
      )}
    </Screen>
  );
}

function rowId(row: ApiRecord) {
  return String(row.lead_id ?? row.id ?? row.request_id ?? '');
}

function proposalIdOf(row: ApiRecord) {
  const proposal = row.proposal && typeof row.proposal === 'object' ? row.proposal as ApiRecord : row;
  return String(row.proposal_id ?? proposal.id ?? proposal.proposal_id ?? '');
}

function ApiLeadCard({ lead, lang }: { lead: ApiRecord; lang: Lang }) {
  const { t } = useApp();
  useAppOptions();
  const id = rowId(lead);
  const request = requestRecord(lead) ?? lead;
  const type = useType();
  const title = textOf(request, 'event_name')?.trim() || requestTitle(request, lang);
  const { preview } = leadResponseAccess(lead);
  const name = leadCustomerName(lead);
  const status = textOf(lead, 'lead_status', 'status', 'availability_status') || 'new';
  const badge = requestStatus(status);
  const guests = requestGuestLabel(request.guest_count ?? request.guests, lang);
  const date = requestDate(textOf(request, 'event_date', 'date'), lang);
  const city = textOf(request, 'city')?.trim();
  const details = [
    { icon: 'calendar', value: date },
    { icon: 'people', value: guests },
    { icon: 'pin', value: city },
  ] as const;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/vendor/lead/${id}` as never)}
      style={({ pressed }) => [market.panel, styles.incoming, pressed && styles.pressed]}>
      <View style={styles.incomingHead}>
        <View style={styles.eventIcon}>
          <Icon name="party" size={20} color={palette.accentDark} />
        </View>
        <View style={styles.headText}>
          <Text style={[styles.ref, { fontSize: type.cardTitle }]} numberOfLines={2}>{title}</Text>
          {name ? (
            <Text style={[styles.provider, { fontSize: type.secondary }]} numberOfLines={2}>
              {lang === 'nl' ? `Van ${name}` : lang === 'ar' ? `من ${name}` : `From ${name}`}
            </Text>
          ) : null}
        </View>
        <Badge label={badge ? t(badge) : t(readableStatus(status))} tone={badge?.tone ?? 'accent'} />
      </View>
      {details.some(({ value }) => value) ? (
        <View style={styles.facts}>
          {details.map(({ icon, value }) => value ? (
            <View style={styles.fact} key={icon}>
              <Icon name={icon} color={palette.muted} size={15} />
              <Text style={[styles.factText, { fontSize: type.caption }]}>{value}</Text>
            </View>
          ) : null)}
        </View>
      ) : null}
      {preview ? (
        <>
          <PreviewServices request={request} />
          <View style={styles.fact}>
            <Icon name="lock" size={14} color={palette.muted} />
            <Text style={[styles.factText, { fontSize: type.caption }]}>
              {t(b('Upgrade je abonnement om de volledige aanvraag te bekijken en een voorstel te sturen.', 'Upgrade your plan to view the complete request and send a proposal.'))}
            </Text>
          </View>
        </>
      ) : null}
      <View style={styles.review}>
        <Text style={[styles.reviewText, { fontSize: type.secondary }]}>{preview ? t(b('Voorbeeld', 'View preview')) : t(b('Aanvraag bekijken', 'Review request'))}</Text>
        <Icon name="chevron" size={16} color={palette.accentDark} />
      </View>
    </Pressable>
  );
}

function proposalTitle(row: ApiRecord) {
  const request = row.request && typeof row.request === 'object' ? row.request as ApiRecord : row;
  const id = String(row.lead_id ?? row.id ?? row.request_id ?? '');
  return textOf(request, 'event_name') || textOf(row, 'reference', 'request_reference') || textOf(request, 'event_type', 'occasion') || `${phrase('Request', currentLanguage())} ${id}`;
}

function answerOf(...records: (ApiRecord | null | undefined)[]) {
  for (const record of records) {
    if (!record) continue;
    const response = (textOf(record, 'response', 'customer_response') ?? '').toLowerCase();
    const status = (textOf(record, 'status', 'proposal_status') ?? '').toLowerCase();
    if (status === 'withdrawn') return 'withdrawn' as const;
    if (response === 'interested' || status === 'interested') return 'interested' as const;
    if (response === 'rejected' || status === 'rejected') return 'rejected' as const;
  }
  return 'sent' as const;
}

function answerLabel(answer: ReturnType<typeof answerOf>) {
  if (answer === 'interested') return 'Interested';
  if (answer === 'rejected') return 'Rejected';
  if (answer === 'withdrawn') return 'Withdrawn';
  return 'Sent';
}

function answerTone(answer: ReturnType<typeof answerOf>): 'good' | 'bad' | 'warn' | 'accent' {
  if (answer === 'interested') return 'good';
  if (answer === 'rejected') return 'bad';
  if (answer === 'withdrawn') return 'warn';
  return 'accent';
}

function proposalReference(row: ApiRecord) {
  const request = row.request && typeof row.request === 'object' ? row.request as ApiRecord : row;
  return textOf(request, 'reference') || requestReference(request, rowId(row));
}

function SentProposalCard({ row, withdrawing, onWithdraw }: { row: ApiRecord; withdrawing: boolean; onWithdraw: (proposalId: string) => void }) {
  const ui = useUiText();
  const type = useType();
  const id = rowId(row);
  const nestedProposal = row.proposal && typeof row.proposal === 'object' ? row.proposal as ApiRecord : row;
  const proposalId = proposalIdOf(row);
  const proposalQuery = useGetProposalQuery(proposalId, { skip: !proposalId });
  const detail = recordOf(proposalQuery.data, 'proposal');
  const proposal = detail ?? nestedProposal;
  const title = proposalTitle(row);
  const cents = proposal.total_cents ?? nestedProposal.total_cents;
  const total = cents == null ? null : Number(cents);
  const answer = answerOf(nestedProposal, row) === 'withdrawn' ? 'withdrawn' : answerOf(detail, proposalQuery.data && typeof proposalQuery.data === 'object' ? proposalQuery.data as ApiRecord : null, nestedProposal, row);
  const withdrawn = answer === 'withdrawn';
  const reference = proposalReference(row);
  const confirmWithdraw = () => Alert.alert(
    ui('Withdraw proposal'),
    [title, reference].join(' · '),
    [
      { text: ui('Cancel'), style: 'cancel' },
      { text: ui('Withdraw proposal'), style: 'destructive', onPress: () => onWithdraw(proposalId) },
    ]
  );

  return (
    <View style={[market.panel, styles.card]}>
      <View style={styles.head}>
        <View style={styles.headText}>
          <Text style={[styles.ref, { fontSize: type.cardTitle }]} numberOfLines={2}>{title}</Text>
          {reference !== title && <Text style={[styles.provider, { fontSize: type.caption }]}>{reference}</Text>}
        </View>
        <Badge label={ui(answerLabel(answer))} tone={answerTone(answer)} />
      </View>
      {proposalQuery.isError && !withdrawn && (
        <Text style={[styles.provider, { fontSize: type.caption }]}>{ui('Could not load the customer response. Pull down to try again.')}</Text>
      )}
      <View style={styles.actions}>
        {Number.isFinite(total) && <Text style={[styles.price, { fontSize: type.body }]}>{euro(total)}</Text>}
        <View style={styles.links}>
          {!withdrawn && !!proposalId && (
            <Pressable accessibilityRole="button" accessibilityLabel={ui('Withdraw proposal')} disabled={withdrawing} onPress={confirmWithdraw} style={styles.link}>
              <Text style={[styles.withdraw, { fontSize: type.caption }]}>{ui('Withdraw')}</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={() => router.push(`/vendor/lead/${id}` as never)} style={styles.link}>
            <Text style={[styles.reviewText, { fontSize: type.caption }]}>{ui('View request')}</Text>
            <Icon name="chevron" size={14} color={palette.accentDark} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: palette.surface, borderRadius: 14, borderWidth: 1, borderColor: palette.line },
  searchInput: { flex: 1, minHeight: 44, color: palette.ink },
  card: { borderRadius: 16, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 2, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  actions: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.line, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  price: { color: palette.ink, fontWeight: '800', paddingVertical: 6, fontVariant: ['tabular-nums'] },
  links: { marginStart: 'auto', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, maxWidth: '100%' },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  withdraw: { color: palette.danger, fontWeight: '600' },
  headText: { flex: 1, gap: 2 },
  ref: { fontWeight: '800', color: palette.ink },
  provider: { color: palette.muted },
  incoming: { padding: 14, gap: 12, borderRadius: 18 },
  pressed: { borderColor: palette.accentMid },
  incomingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eventIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line, paddingTop: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  factText: { flexShrink: 1, color: palette.inkSecondary, fontWeight: '500' },
  review: { width: '50%', alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: palette.accentSoft, paddingHorizontal: 14, minHeight: 42, borderRadius: 12 },
  reviewText: { color: palette.accentDark, fontWeight: '700', flexShrink: 1 },
  switcher: { flexDirection: 'row', gap: 8 },
  switchButton: { flex: 1, minHeight: 40, paddingHorizontal: 8 },
});
