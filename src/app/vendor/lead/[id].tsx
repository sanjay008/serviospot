import { LockedContact } from '@/components/LockedContact';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { canRespondRequests, isUpgradeRequired, upgradePayloadOf } from '@/payments/planFeatures';
import { Image } from 'expo-image';
import { apiMediaUri } from '@/api/media';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, type ApiRecord, useGetLeadQuery, useGetVendorDashboardQuery, useSaveAvailabilityMutation } from '@/api';
import { leadCustomerDetails, leadResponseAccess, recordOf } from '@/api/mappers';
import { VendorRequestBrief, readableStatus, requestRecord, requestReference, requestStatus } from '@/components/RequestBrief';
import { useApp as useSession } from '@/state/store';
import { Badge } from '@/flow2/components/Badge';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { ChipSingle } from '@/flow2/components/Chip';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Field } from '@/flow2/components/Field';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { useType } from '@/hooks/use-type';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { palette, radius } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { b, labelOf } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';

export default function VendorLeadDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useApp();
  const lists = useAppOptions();
  const type = useType();
  const { session, restored } = useSession();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const query = useGetLeadQuery(id, { skip: !enabled || !id });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const { refetch } = query;
  useFocusEffect(useCallback(() => {
    if (!enabled || !id) return;
    const refresh = () => { void refetch(); };
    refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => listener.remove();
  }, [enabled, id, refetch]));
  const [saveAvailability, availabilityState] = useSaveAvailabilityMutation();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeSource, setUpgradeSource] = useState<unknown>(null);
  const lead = recordOf(query.currentData, 'lead') as ApiRecord | null;
  const request = requestRecord(lead);
  useEffect(() => {
    if (!__DEV__ || !lead || query.isFetching) return;
    const customer = leadCustomerDetails(lead);
    console.log('[Vendor contact]', {
      is_masked: lead.is_masked, upgrade_required: lead.upgrade_required,
      can_respond: lead.can_respond, contact_released: lead.contact_released,
      hasEmail: !!customer.email, hasPhone: !!customer.phone,
      showUpgradeLock: leadResponseAccess(lead).preview,
    });
  }, [lead, query.isFetching]);

  if (!enabled) return <Screen header={<Header title={t(b('Aanvraagdetails', 'Request Details'))} back />} canvas={palette.bg}><EmptyState icon="inbox" title={t(b('API niet beschikbaar', 'Vendor API unavailable'))} body={t(b('Log in als aanbieder om deze aanvraag te laden.', 'Sign in as a vendor and enable the API to load this request.'))} /></Screen>;
  if (query.isLoading) return <Screen header={<Header title={t(b('Aanvraagdetails', 'Request Details'))} back />} canvas={palette.bg} loading />;
  if (query.isError || !lead || !request) {
    const backendError = query.error && typeof query.error === 'object' && 'message' in query.error && typeof query.error.message === 'string' ? query.error.message.trim() : '';
    return <Screen header={<Header title={t(b('Aanvraagdetails', 'Request Details'))} back />} canvas={palette.bg}><EmptyState icon="inbox" title={t(b('Aanvraag niet beschikbaar', 'Request unavailable'))} body={backendError} action={t(b('Terug', 'Back'))} onAction={() => router.back()} /></Screen>;
  }

  const access = leadResponseAccess(lead);
  const canRespond = access.allowed && canRespondRequests(lead, query.data, dashboardQuery.data);
  const showUpgrade = (source: unknown) => {
    setUpgradeSource(source ?? lead ?? dashboardQuery.data);
    setUpgradeOpen(true);
  };
  const customer = leadCustomerDetails(lead);
  const photo = apiMediaUri(customer.photo);
  const missing = t(b('Niet opgegeven', 'Not provided'));
  const leadId = String(lead.lead_id ?? lead.id ?? id);
  const statusKey = String(request.status ?? '').toLowerCase();
  const requestBadge = requestStatus(statusKey);
  const saved = status || String(lead.availability_status ?? lead.availability ?? '');

  const save = async (next: string) => {
    if (!canRespond) {
      showUpgrade(lead);
      return;
    }
    const availability = next === 'available' || next === 'partial' || next === 'maybe' || next === 'unavailable' ? next : 'available';
    setError('');
    try {
      await saveAvailability({ lead_id: leadId, status: availability }).unwrap();
      setStatus(availability);
    } catch (cause) {
      if (isUpgradeRequired(cause) || isUpgradeRequired(upgradePayloadOf(cause))) {
        showUpgrade(upgradePayloadOf(cause));
        return;
      }
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message.trim() : '';
      setError(message);
    }
  };

  return (
    <Screen
      refreshing={query.isFetching}
      onRefresh={() => { void query.refetch(); }}
      canvas={palette.bg}
      header={
        <Header
          title={t(b('Aanvraagdetails', 'Request Details'))}
          subtitle={requestReference(request, id)}
          back
          right={requestBadge ? <Badge label={t(requestBadge)} tone={requestBadge.tone} /> : statusKey ? <Badge label={readableStatus(statusKey)} /> : undefined}
        />
      }>
      {access.preview ? (
        <LockedContact onUpgrade={() => showUpgrade(lead)} />
      ) : (
        <Card style={styles.customer}>
          <View style={styles.identity}>
            <View style={styles.avatar}>
              {photo ? <Image source={{ uri: photo }} style={styles.avatar} contentFit="cover" /> : <Icon name="person" size={22} color={palette.accentDark} />}
            </View>
            <View style={styles.copy}>
              <Text style={[styles.caption, { fontSize: type.caption }]}>{t(b('Klantgegevens', 'Customer details'))}</Text>
              <Text style={[styles.name, { fontSize: type.cardTitle }]}>{customer.name || t(b('Klant', 'Customer'))}</Text>
            </View>
          </View>
          {!customer.phone && !customer.email ? (
            <Notice tone="info" body={t(b('Geen contactgegevens ontvangen voor deze aanvraag.', 'No contact details were returned for this request.'))} />
          ) : null}
          {[
            { label: t(b('Landcode', 'Country code')), value: customer.countryCode },
            { label: t(b('Telefoon', 'Phone')), value: customer.phone },
            { label: t(b('E-mail', 'Email')), value: customer.email },
          ].map(({ label, value }) => (
            <View key={label} style={styles.line}>
              <Text style={[styles.caption, { fontSize: type.secondary }]}>{label}</Text>
              <Text selectable={!!value} style={[styles.value, { fontSize: type.secondary }]}>{value || missing}</Text>
            </View>
          ))}
        </Card>
      )}
      <VendorRequestBrief request={request} preview={access.preview} />
      {!access.preview ? (
        <>
          <Card>
            <SectionTitle title={t(b('Jouw beschikbaarheid', 'Your availability'))} subtitle={t(b('Kies een antwoord. Het wordt meteen opgeslagen.', 'Choose an answer and save it to the server.'))} />
            <Field>
              <ChipSingle
                options={lists.leadAvailability.map((item) => item.value)}
                value={saved || lists.leadAvailability[0]?.value || 'available'}
                onChange={(value) => { void save(value); }}
                labelOf={(value) => labelOf(lists.leadAvailability, value, lang)}
              />
            </Field>
            {availabilityState.isLoading ? <Text style={styles.saving}>{t(b('Opslaan…', 'Saving…'))}</Text> : null}
            {error ? <Notice tone="error" body={error} /> : null}
          </Card>
          <View style={styles.actions}>
            <Button
              label={t(b('Voorstel maken', 'Compose proposal'))}
              onPress={() => {
                if (!canRespond) {
                  showUpgrade(lead);
                  return;
                }
                router.push(`/vendor/proposal/${leadId}` as never);
              }}
            />
          </View>
        </>
      ) : null}
      <UpgradePrompt
        modalOnly
        visible={upgradeOpen}
        title={t(b('Aanvragen', 'Requests'))}
        body={t(b('Upgrade je abonnement om op deze aanvraag te reageren.', 'Upgrade your plan to respond to this request.'))}
        source={upgradeSource}
        onClose={() => setUpgradeOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  customer: { gap: 4 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  avatar: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: palette.well, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 3 },
  caption: { flex: 1, color: palette.muted },
  name: { color: palette.ink, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  value: { flex: 1, textAlign: 'right', color: palette.ink, fontWeight: '600' },
  actions: { gap: 10 },
  saving: { color: palette.muted },
});
