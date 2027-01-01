import { useUiText } from '@/localization/useUiText';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { ChipSingle } from '@/flow2/components/Chip';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Field } from '@/flow2/components/Field';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { parseEuro } from '@/data/format';
import { DateField } from '@/flow2/components/DateField';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { palette, radius } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { money } from '@/flow2/data/format';
import { useAppOptions } from '@/flow2/data/appOptions';
import { b, labelOf } from '@/flow2/data/options';
import type { Availability } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { API_ENABLED, useGetLeadQuery, useGetVendorDashboardQuery, useSaveAvailabilityMutation, useSaveProposalMutation, type ApiRecord } from '@/api';
import { leadResponseAccess, recordOf, textOf } from '@/api/mappers';
import { canRespondRequests, isUpgradeRequired, upgradePayloadOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { useApp as useSession } from '@/state/store';

export default function VendorProposalBuilderScreen() {
  const ui = useUiText();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useApp();
  const lists = useAppOptions();
  const { session } = useSession();
  const enabled = API_ENABLED && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const leadQuery = useGetLeadQuery(id, { skip: !enabled || !id });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const [saveAvailability] = useSaveAvailabilityMutation();
  const [saveProposal, saveProposalState] = useSaveProposalMutation();
  const type = useType();
  const [availability, setAvailability] = useState<Availability>('full');
  const [foodPrice, setFoodPrice] = useState('');
  const [staffPrice, setStaffPrice] = useState('');
  const [materialPrice, setMaterialPrice] = useState('');
  const [travelPrice, setTravelPrice] = useState('');
  const [deposit, setDeposit] = useState('0');
  const [validUntil, setValidUntil] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeSource, setUpgradeSource] = useState<unknown>(null);
  const lead = recordOf(leadQuery.data, 'lead') as ApiRecord | null;
  const request = lead?.request && typeof lead.request === 'object' ? lead.request as ApiRecord : lead;
  const leadId = String(lead?.lead_id ?? lead?.id ?? id);
  const guestCount = Number(request?.guest_count ?? request?.guests ?? 0) || 0;

  if (!enabled) {
    return <Screen header={<Header title={t(b('Voorstel', 'Proposal'))} back />}><EmptyState icon="inbox" title={ui('Vendor API unavailable')} body={ui('Sign in as a vendor and enable the API to compose a server proposal.')} /></Screen>;
  }
  if (leadQuery.isLoading) return <Screen header={<Header title={t(b('Voorstel', 'Proposal'))} back />} loading />;
  if (!lead || !request || leadQuery.isError) {
    return (
      <Screen header={<Header title={t(b('Voorstel', 'Proposal'))} back />}>
        <EmptyState icon="inbox" title={t(b('Niet gevonden', 'Not found'))} body={t(b('Deze aanvraag bestaat niet.', 'This request does not exist.'))} action={t(b('Terug', 'Back'))} onAction={() => router.back()} />
      </Screen>
    );
  }

  const canRespond = leadResponseAccess(lead).allowed && canRespondRequests(lead, leadQuery.data, dashboardQuery.data);
  if (!sent && !canRespond) {
    return (
      <Screen header={<Header title={t(b('Voorstel', 'Proposal'))} back />}>
        <UpgradePrompt
          title={t(b('Aanvragen', 'Requests'))}
          body={t(b('Upgrade je abonnement om een voorstel te sturen.', 'Upgrade your plan to send a proposal.'))}
          source={lead}
        />
      </Screen>
    );
  }

  const depositCents = parseEuro(deposit);
  const total = [foodPrice, staffPrice, materialPrice, travelPrice].reduce((sum, value) => sum + (Number(value) || 0), 0);
  const perGuest = guestCount ? Math.round((total / guestCount) * 100) / 100 : 0;

  const send = async () => {
    setError('');
    if (enabled) {
      const status = availability === 'full' ? 'available' : availability === 'partial' ? 'partial' : availability === 'conditional' ? 'maybe' : 'unavailable';
      try {
        await saveAvailability({ lead_id: leadId, status }).unwrap();
        if (availability !== 'none') {
          await saveProposal({
            lead_id: leadId,
            message: '',
            guest_count: guestCount,
            food_cents: Math.round((Number(foodPrice) || 0) * 100),
            drinks_cents: 0,
            staff_cents: Math.round((Number(staffPrice) || 0) * 100),
            delivery_cents: Math.round((Number(travelPrice) || 0) * 100),
            equipment_cents: Math.round((Number(materialPrice) || 0) * 100),
            other_cents: 0,
            discount_cents: 0,
            expires_at: validUntil || undefined,
            details: { deposit_cents: depositCents, availability },
          }).unwrap();
        }
      } catch (cause) {
        if (isUpgradeRequired(cause) || isUpgradeRequired(upgradePayloadOf(cause))) {
          setUpgradeSource(upgradePayloadOf(cause));
          setUpgradeOpen(true);
          setError('');
          return;
        }
        setError(ui('Could not save your proposal. Please review the details and try again.'));
        return;
      }
    }
    setSent(true);
  };

  if (sent) {
    return (
      <Screen header={<Header title={t(b('Voorstel verzonden', 'Proposal sent'))} back={false} />}>
        <Card>
          <View style={styles.doneHead}>
            <View style={styles.doneIcon}>
              <Icon name="send" color={palette.accent} size={22} />
            </View>
            <Text style={[styles.doneTitle, { fontSize: type.sectionTitle }]}>{t(b('Voorstel verzonden', 'Proposal sent'))}</Text>
          </View>
          <Text style={[styles.doneText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 7) }]}>
            {t(b('All-inprijs', 'All-in price'))}: {money(total, lang)} · {money(perGuest, lang)} {t(b('p.p.', 'p.p.'))} · {t(b('borg', 'deposit'))} {money(depositCents / 100, lang)}
          </Text>
          <Notice tone="accent" body={t(b('Nooit een verstuurd voorstel stilzwijgend wijzigen. Een inhoudelijke wijziging maakt een nieuwe versie.', 'Never silently edit a sent proposal. A material change creates a new version.'))} />
          <Button label={t(b('Ga naar voorstellen', 'Go to proposals'))} onPress={() => router.replace({ pathname: '/vendor/leads', params: { view: 'proposals' } } as any)} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      liftFooter={false}
      refreshing={leadQuery.isFetching && !leadQuery.isLoading}
      onRefresh={() => { void leadQuery.refetch(); }}
      header={<Header title={t(b('Voorstel maken', 'Compose proposal'))} subtitle={textOf(request, 'event_type', 'occasion') || ui('Customer request')} back />}>
      <Card>
        <SectionTitle title={t(b('Beschikbaarheid', 'Availability'))} />
        <Field>
          <ChipSingle
            options={lists.proposalAvailability.map((item) => item.value)}
            value={availability}
            onChange={(value) => setAvailability(value as Availability)}
            labelOf={(value) => labelOf(lists.proposalAvailability, value, lang)}
          />
        </Field>
      </Card>

      <Card>
        <SectionTitle title={t(b('Positiebasering per gast', 'Portion basis per guest'))} subtitle={`${guestCount} ${t(b('gasten', 'guests'))}`} />
        <Notice tone="info" body={t(b('Vermeld of het aanbod voldoende is voor alle gasten of een selectie per gast.', 'State whether the offer is enough for all guests or a selection per guest.'))} />
      </Card>

      <Card>
        <SectionTitle title={t(b('Eén all-inprijs (incl. btw)', 'One all-in price (incl. VAT)'))} subtitle={t(b('Uitsplitsing telt exact op tot het totaal.', 'The breakdown adds up exactly to the total.'))} />
        <Input label={t(b('Eten incl. btw (€)', 'Food incl. VAT (€)'))} value={foodPrice} onChangeText={setFoodPrice} keyboardType="numeric" />
        <Input label={t(b('Personeel incl. btw (€)', 'Staff incl. VAT (€)'))} value={staffPrice} onChangeText={setStaffPrice} keyboardType="numeric" />
        <Input label={t(b('Materialen incl. btw (€)', 'Equipment incl. VAT (€)'))} value={materialPrice} onChangeText={setMaterialPrice} keyboardType="numeric" />
        <Input label={t(b('Vervoer incl. btw (€)', 'Transport incl. VAT (€)'))} value={travelPrice} onChangeText={setTravelPrice} keyboardType="numeric" />
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { fontSize: type.body }]}>{t(b('Totaal', 'Total'))}</Text>
          <Text style={[styles.totalValue, { fontSize: type.sectionTitle }]}>{money(total, lang)}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { fontSize: type.body }]}>{t(b('Per gast', 'Per guest'))}</Text>
          <Text style={[styles.totalValue, { fontSize: type.sectionTitle }]}>{money(perGuest, lang)}</Text>
        </View>
      </Card>

      <Card>
        <Input label={t(b('Terugbetaalbare borg (€), apart', 'Refundable deposit (€), separate'))} value={deposit} onChangeText={setDeposit} keyboardType="numeric" />
        <DateField label={t(b('Geldig tot', 'Valid until'))} value={validUntil} onChange={setValidUntil} />
      </Card>

      {error ? <Notice tone="error" body={error} /> : null}
      <Button label={t(b('Voorstel versturen', 'Send proposal'))} loading={saveProposalState.isLoading} onPress={() => {
        if (!canRespond) {
          setUpgradeSource(lead);
          setUpgradeOpen(true);
          return;
        }
        void send();
      }} />
      <UpgradePrompt
        modalOnly
        visible={upgradeOpen}
        title={t(b('Aanvragen', 'Requests'))}
        body={t(b('Upgrade je abonnement om een voorstel te sturen.', 'Upgrade your plan to send a proposal.'))}
        source={upgradeSource ?? lead}
        onClose={() => setUpgradeOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  totalRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: radius.xl, backgroundColor: palette.ink },
  totalLabel: { fontWeight: '700', color: palette.white },
  totalValue: { fontWeight: '800', color: palette.saffron },
  doneHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  doneIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontWeight: '800', color: palette.ink },
  doneText: { color: palette.ink },
});
