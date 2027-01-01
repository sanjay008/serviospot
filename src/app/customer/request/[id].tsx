import { market } from '@/components/MarketDesign';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  API_ENABLED,
  useCancelRequestMutation,
  useCloseRequestMutation,
  // useDuplicateRequestMutation,
  useGetProposalsQuery,
  useGetRequestDetailsQuery,
  useUpdateRequestMutation,
} from '@/api';
import { euro } from '@/data/format';
import { proposalDepositCents, recordOf, rowsOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { RequestBrief, canUpdateRequest, readableStatus, requestGuestLabel, requestReference, requestStatus } from '@/components/RequestBrief';
import { RequestListCard } from '@/components/RequestListCard';
import { Badge } from '@/flow2/components/Badge';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useResponsive } from '@/hooks/use-responsive';
import { leading, useType } from '@/hooks/use-type';

type Sheet = 'update' | 'cancel' | null;

const TERMINAL = new Set(['cancelled', 'canceled', 'closed', 'completed']);

export default function RequestDetailScreen() {
  const { id = '', view } = useLocalSearchParams<{ id: string; view?: string | string[] }>();
  const proposalsOnly = (Array.isArray(view) ? view[0] : view) === 'proposals';
  const { t, lang } = useApp();
  const type = useType();
  const query = useGetRequestDetailsQuery(id, { skip: !API_ENABLED || !id });
  const proposalsQuery = useGetProposalsQuery(id, { skip: !API_ENABLED || !id });
  const request = recordOf(query.data, 'request');
  const proposals = rowsOf(proposalsQuery.data);
  const [updateRequest, updateState] = useUpdateRequestMutation();
  // const [duplicateRequest, duplicateState] = useDuplicateRequestMutation();
  const [closeRequest, closeState] = useCloseRequestMutation();
  const [cancelRequest, cancelState] = useCancelRequestMutation();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [guestCount, setGuestCount] = useState('');
  const [updateNote, setUpdateNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const statusKey = String(request?.status ?? '').toLowerCase();
  const status = requestStatus(statusKey);
  const locked = TERMINAL.has(statusKey);
  const canUpdate = canUpdateRequest(statusKey);
  const reference = request ? requestReference(request, id) : '';

  const openUpdate = () => {
    if (!canUpdate) return;
    setFormError('');
    setGuestCount(String(request?.guest_count ?? ''));
    setUpdateNote('');
    setSheet('update');
  };

  const saveUpdate = async () => {
    if (!canUpdate) {
      setSheet(null);
      setFormError('');
      setError(t(b('Deze aanvraag kan niet meer worden bijgewerkt.', 'This request can no longer be updated.')));
      return;
    }
    const guests = Number(guestCount);
    if (!Number.isFinite(guests) || guests <= 0) {
      setFormError(t(b('Vul een geldig aantal gasten in.', 'Enter a valid guest count.')));
      return;
    }
    try {
      const details = (() => {
        const value = request?.details;
        if (value && typeof value === 'object' && !Array.isArray(value)) return value as ApiRecord;
        if (typeof value === 'string' && value.trim()) {
          try {
            const parsed = JSON.parse(value) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as ApiRecord;
          } catch {
            return {};
          }
        }
        return {};
      })();
      const fulfilment = String(details.fulfilment ?? request?.fulfilment ?? '');
      const onsite = fulfilment === 'onsite';
      await updateRequest({
        request_id: id,
        event_name: String(request?.event_name ?? details.event_name ?? ''),
        event_type: String(request?.event_type ?? 'event'),
        event_date: String(request?.event_date ?? ''),
        address: String(request?.address ?? details.address ?? ''),
        city: String(request?.city ?? ''),
        postcode: String(request?.postcode ?? ''),
        guest_count: guests,
        cuisines: Array.isArray(request?.cuisines) ? request.cuisines : [],
        ...(onsite && request?.start_time ? { start_time: request.start_time } : {}),
        ...(onsite && request?.end_time ? { end_time: request.end_time } : {}),
        ...(onsite && Array.isArray(request?.services) ? { services: request.services } : {}),
        details: {
          ...details,
          fulfilment,
          drink_offerings: Array.isArray(details.drink_offerings) ? details.drink_offerings : Array.isArray(request?.drink_offerings) ? request.drink_offerings : [],
          service_offerings: Array.isArray(details.service_offerings) ? details.service_offerings : Array.isArray(request?.service_offerings) ? request.service_offerings : [],
          rental_items: Array.isArray(details.rental_items) ? details.rental_items : Array.isArray(request?.rental_items) ? request.rental_items : [],
        },
        needs: Array.isArray(request?.needs) ? (request.needs as string[]) : [],
        description: updateNote.trim() || undefined,
      }).unwrap();
      setSheet(null);
      setError('');
      setNotice(t(b('Aanvraag bijgewerkt.', 'Request updated.')));
      void query.refetch();
    } catch (cause) {
      setFormError(messageOf(cause, t(b('De aanvraag kon niet worden bijgewerkt.', 'Could not update this request.'))));
    }
  };

  // const saveDuplicate = async () => {
  //   try {
  //     await duplicateRequest(id).unwrap();
  //     setError('');
  //     setNotice(t(b('Aanvraag gedupliceerd.', 'Request duplicated.')));
  //   } catch {
  //     setNotice('');
  //     setError(t(b('Deze aanvraag kon niet worden gedupliceerd.', 'Could not duplicate this request.')));
  //   }
  // };

  const saveClose = async () => {
    setError('');
    try {
      await closeRequest(id).unwrap();
      router.replace('/customer' as never);
    } catch {
      setError(t(b('Deze aanvraag kon niet worden gesloten.', 'Could not close this request.')));
    }
  };

  const saveCancel = async () => {
    if (!cancelReason.trim()) {
      setFormError(t(b('Vul een reden in om te annuleren.', 'Enter a reason to cancel this request.')));
      return;
    }
    try {
      await cancelRequest({ request_id: id, reason: cancelReason.trim() }).unwrap();
      setSheet(null);
      setCancelReason('');
      setError('');
      setNotice(t(b('Aanvraag geannuleerd.', 'Request cancelled.')));
      void query.refetch();
    } catch {
      setFormError(t(b('Deze aanvraag kon niet worden geannuleerd.', 'Could not cancel this request.')));
    }
  };

  if (!API_ENABLED) {
    return (
      <Screen header={<Header title={t(b('Aanvraagdetails', 'Request Details'))} back />} canvas={palette.bg}>
        <EmptyState icon="doc" title={t(b('API niet beschikbaar', 'API unavailable'))} body={t(b('Verbind met de API om de aanvraag te laden.', 'Connect to the API to load request details.'))} />
      </Screen>
    );
  }
  if (!proposalsOnly && !query.isLoading && !request) {
    return (
      <Screen header={<Header title={t(b('Aanvraagdetails', 'Request Details'))} back />} canvas={palette.bg}>
        <EmptyState icon="doc" title={t(b('Aanvraag niet gevonden', 'Request not found'))} body={t(b('De server gaf geen aanvraagdetails terug.', 'The server returned no request details.'))} action={t(b('Terug', 'Back'))} onAction={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen
      loading={proposalsOnly ? proposalsQuery.isLoading && proposals.length === 0 : query.isLoading}
      refreshing={(query.isFetching || proposalsQuery.isFetching) && !(proposalsOnly ? proposalsQuery.isLoading : query.isLoading)}
      onRefresh={() => { void query.refetch(); void proposalsQuery.refetch(); }}
      canvas={palette.bg}
      header={
        <Header
          title={proposalsOnly ? t(b('Voorstellen', 'Proposals')) : t(b('Aanvraagdetails', 'Request Details'))}
          subtitle={reference}
          back
          right={status ? <Badge label={t(status)} tone={status.tone} /> : statusKey ? <Badge label={readableStatus(statusKey)} /> : undefined}
        />
      }>
      {request || proposalsOnly ? (
        <>
          {proposalsOnly ? null : request ? <RequestBrief request={request} /> : null}

          {proposalsOnly ? (
            <>
              {proposalsQuery.isError ? (
                <Notice tone="error" body={t(b('Voorstellen konden niet worden geladen. Trek omlaag om opnieuw te proberen.', 'Proposals could not be loaded. Pull down to retry.'))} />
              ) : null}
              {proposalsQuery.isLoading && proposals.length === 0 ? (
                <Text style={[styles.note, { fontSize: type.secondary }]}>{t(b('Voorstellen laden…', 'Loading proposals…'))}</Text>
              ) : !proposalsQuery.isError && proposals.length === 0 ? (
                <EmptyState icon="doc" title={t(b('Nog geen voorstellen', 'No proposals yet'))} body={t(b('Nog geen voorstellen ontvangen.', 'No proposals received yet.'))} />
              ) : proposals.map((proposal, index) => (
                <ProposalOfferCard key={proposalIdOf(proposal) || String(index)} proposal={proposal} />
              ))}
            </>
          ) : (
          <Section title={t(b('Voorstellen', 'Proposals'))}>
            <Text style={[styles.note, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>
              {proposalsQuery.isLoading
                ? t(b('Voorstellen laden…', 'Loading proposals…'))
                : proposals.length === 0
                  ? t(b('Nog geen voorstellen ontvangen.', 'No proposals received yet.'))
                  : proposals.length === 1
                    ? t(b('1 voorstel ontvangen.', '1 proposal received.'))
                    : t(b(`${proposals.length} voorstellen ontvangen.`, `${proposals.length} proposals received.`))}
            </Text>
            {proposals.map((proposal, index) => {
              const source = proposalSource(proposal);
              const proposalId = proposalIdOf(proposal);
              const deposit = proposalDepositCents(source) ?? proposalDepositCents(proposal);
              const name = proposalName(proposal);
              return (
                <Pressable
                  key={proposalId || index}
                  accessibilityRole="button"
                  disabled={!proposalId}
                  onPress={() => router.push(`/customer/proposal/${proposalId}` as never)}
                  style={({ pressed }) => [styles.proposalRow, pressed && styles.proposalPressed]}>
                  <View style={styles.proposalCopy}>
                    <Text style={[styles.proposalName, { fontSize: type.secondary }]}>{name || t(b('Voorstel', 'Proposal'))}</Text>
                    {deposit != null ? (
                      <Text style={[styles.note, { fontSize: type.caption }]}>{t(b('Terugbetaalbare borg', 'Refundable deposit'))} · {euro(deposit)}</Text>
                    ) : null}
                  </View>
                  {proposalId ? <Icon name="chevron" color={palette.accentDark} size={16} /> : null}
                </Pressable>
              );
            })}
          </Section>
          )}

          {notice ? <Notice tone="success" body={notice} /> : null}
          {error ? <Notice tone="error" body={error} /> : null}

          {proposalsOnly ? null : (
          <Section title={t(b('Aanvraag beheren', 'Manage request'))}>
            {canUpdate ? (
              <ActionRow icon="edit" label={t(b('Aanvraag bijwerken', 'Update request'))} primary onPress={openUpdate} />
            ) : null}
            {/* <ActionRow icon="copy" label={t(b('Aanvraag dupliceren', 'Duplicate request'))} loading={duplicateState.isLoading} onPress={() => void saveDuplicate()} /> */}
            {!locked ? (
              <ActionRow icon="close" label={t(b('Sluiten', 'Close'))} loading={closeState.isLoading} onPress={() => void saveClose()} />
            ) : null}
            {!locked ? (
              <Pressable accessibilityRole="button" onPress={() => { setFormError(''); setSheet('cancel'); }} style={styles.cancelLink}>
                <Text style={[styles.cancelText, { fontSize: type.secondary }]}>{t(b('Aanvraag annuleren', 'Cancel request'))}</Text>
              </Pressable>
            ) : null}
          </Section>
          )}
        </>
      ) : null}

      <SheetFrame
        visible={sheet === 'update' && canUpdate}
        title={t(b('Aanvraag bijwerken', 'Update request'))}
        onClose={() => setSheet(null)}>
        <Text style={[styles.sheetHint, { fontSize: type.caption }]}>
          {t(b('Huidig aantal gasten', 'Current guest count'))}: {requestGuestLabel(request?.guest_count, lang) || '—'}
        </Text>
        <Input label={t(b('Aantal gasten', 'Guest count'))} value={guestCount} onChangeText={setGuestCount} keyboardType="number-pad" />
        <Input label={t(b('Notitie', 'Update note'))} value={updateNote} onChangeText={setUpdateNote} placeholder={t(b('Beschrijf de wijziging', 'Describe the change'))} multiline />
        {formError ? <Notice tone="error" body={formError} /> : null}
        <Button label={t(b('Wijzigingen opslaan', 'Save changes'))} loading={updateState.isLoading} onPress={() => void saveUpdate()} />
      </SheetFrame>

      <SheetFrame
        visible={sheet === 'cancel'}
        title={t(b('Aanvraag annuleren', 'Cancel request'))}
        onClose={() => setSheet(null)}>
        <Text style={[styles.sheetHint, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>
          {t(b('Annuleren stopt nieuwe voorstellen. Een afspraak die je al rechtstreeks met een aanbieder maakte, wordt hier niet geannuleerd.', 'Cancelling stops new proposals. An agreement you already made directly with a provider is not cancelled here.'))}
        </Text>
        <Input label={t(b('Reden', 'Cancellation reason'))} value={cancelReason} onChangeText={setCancelReason} placeholder={t(b('Waarom annuleer je?', 'Why are you cancelling?'))} multiline />
        {formError ? <Notice tone="error" body={formError} /> : null}
        <Button label={t(b('Annuleren bevestigen', 'Confirm cancellation'))} variant="danger" loading={cancelState.isLoading} onPress={() => void saveCancel()} />
        <Button label={t(b('Aanvraag houden', 'Keep request'))} variant="ghost" onPress={() => setSheet(null)} />
      </SheetFrame>

    </Screen>
  );
}

function SheetFrame({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useResponsive();
  const type = useType();
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        pointerEvents="box-none"
        style={[styles.sheetHost, { paddingTop: insets.top + spacing.sm }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, market.sheet, { paddingBottom: Math.max(insets.bottom, spacing.sm), maxWidth: width >= 768 ? 560 : width }]}>
          <View style={styles.handle} />
          <Text style={[styles.sheetTitle, { fontSize: type.sectionTitle }]}>{title}</Text>
          <ScrollView
            style={styles.sheetScroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
            showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ActionRow({ icon, label, onPress, primary, loading }: { icon: IconName; label: string; onPress: () => void; primary?: boolean; loading?: boolean }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!loading, busy: !!loading }} disabled={loading} onPress={onPress} style={[styles.action, primary && styles.actionPrimary]}>
      <Icon name={icon} color={primary ? palette.white : palette.accentDark} size={16} />
      <Text style={[styles.actionLabel, primary && styles.actionLabelPrimary, { fontSize: type.body, lineHeight: leading(type.body, 4) }]}>{loading ? '…' : label}</Text>
    </Pressable>
  );
}

function proposalText(record: ApiRecord | null | undefined, ...keys: string[]) {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim() && value.trim() !== 'false' && value.trim() !== 'null') return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function nestedRecord(record: ApiRecord | null | undefined, key: string) {
  const value = record?.[key];
  return value && typeof value === 'object' && !Array.isArray(value) ? value as ApiRecord : null;
}

function proposalSource(row: ApiRecord) {
  return nestedRecord(row, 'proposal') ?? row;
}

function proposalIdOf(row: ApiRecord) {
  const source = proposalSource(row);
  return proposalText(source, 'proposal_id', 'id') || proposalText(row, 'proposal_id', 'id');
}

function proposalName(row: ApiRecord) {
  const source = proposalSource(row);
  const provider = nestedRecord(source, 'provider') ?? nestedRecord(row, 'provider') ?? nestedRecord(source, 'vendor') ?? nestedRecord(row, 'vendor');
  return proposalText(source, 'provider_name', 'business_name', 'vendor_name', 'name')
    || proposalText(row, 'provider_name', 'business_name', 'vendor_name', 'name')
    || proposalText(provider, 'business_name', 'display_name', 'provider_name', 'name');
}

function ProposalOfferCard({ proposal }: { proposal: ApiRecord }) {
  const { t } = useApp();
  const source = proposalSource(proposal);
  const proposalId = proposalIdOf(proposal);
  const name = proposalName(proposal) || t(b('Voorstel', 'Proposal'));
  const statusKey = String(source.status ?? proposal.status ?? source.customer_response ?? proposal.customer_response ?? '').toLowerCase();
  const status = requestStatus(statusKey);
  const total = moneyCents(source, 'total_cents', 'price_cents', 'amount_cents') ?? moneyCents(proposal, 'total_cents', 'price_cents', 'amount_cents');
  const deposit = proposalDepositCents(source) ?? proposalDepositCents(proposal);
  return (
    <RequestListCard
      title={name}
      trailing={total != null ? euro(total) : undefined}
      meta={deposit != null ? `${t(b('Terugbetaalbare borg', 'Refundable deposit'))} ${euro(deposit)}` : undefined}
      status={status ? t(status) : statusKey ? readableStatus(statusKey) : undefined}
      statusTone={status?.tone ?? 'accent'}
      disabled={!proposalId}
      onPress={proposalId ? () => router.push(`/customer/proposal/${proposalId}` as never) : undefined}
    />
  );
}

function moneyCents(record: ApiRecord, ...keys: string[]) {
  for (const key of keys) {
    if (!(key in record) || record[key] == null || record[key] === '') continue;
    const value = Number(record[key]);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <SectionTitle title={title} />
      {children}
    </Card>
  );
}

function messageOf(cause: unknown, fallback: string) {
  return cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : fallback;
}

const styles = StyleSheet.create({
  hero: { gap: spacing.xxs },
  heroTitle: { color: palette.ink, fontWeight: '700', letterSpacing: -0.3 },
  section: { color: palette.ink, fontWeight: '600' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  fact: { width: '47%', minWidth: 140, flexGrow: 1, flexDirection: 'row', gap: spacing.sm },
  factWide: { width: '100%' },
  factIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accentSoft,
  },
  factCopy: { flex: 1, gap: 2, minWidth: 0 },
  factLabel: { color: palette.muted, fontWeight: '500' },
  factValue: { color: palette.ink, fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    maxWidth: '100%',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: palette.well,
    borderWidth: 1,
    borderColor: palette.line,
  },
  chipText: { color: palette.inkSecondary, fontWeight: '500' },
  note: { color: palette.inkSecondary, fontWeight: '400' },
  proposalRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  proposalPressed: { opacity: 0.7 },
  proposalCopy: { flex: 1, minWidth: 0 },
  proposalName: { color: palette.ink, fontWeight: '600' },
  action: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: palette.surfaceRaised,
    borderWidth: 1.5,
    borderColor: palette.lineStrong,
  },
  actionPrimary: { backgroundColor: palette.accent, borderColor: palette.accent },
  actionLabel: { color: palette.ink, fontWeight: '700', textAlign: 'center' },
  actionLabelPrimary: { color: palette.white },
  cancelLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: palette.danger, fontWeight: '600' },
  sheetHost: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: palette.overlay },
  sheet: {
    width: '100%',
    maxHeight: '100%',
    flexShrink: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: palette.surface,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: radius.full, backgroundColor: palette.lineStrong, marginBottom: spacing.md },
  sheetTitle: { color: palette.ink, fontWeight: '700', marginBottom: spacing.md },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetBody: { gap: spacing.md, paddingBottom: spacing.lg },
  sheetHint: { color: palette.inkSecondary, fontWeight: '400' },
});
