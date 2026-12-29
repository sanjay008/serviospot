import { router, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useChangeSubscriptionMutation, useGetMolliePaymentMutation, useGetPlansQuery, useGetSubscriptionQuery, useGetVendorDashboardQuery, useGetVendorProfileQuery } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { applyPlanChange, previewPlanChange } from '@/payments/changePlan';
import { planCards, subscriptionPlan } from '@/payments/planCards';
import { changeConfirmMessage, formatDay, subscriptionOf } from '@/payments/subscription';

export default function UpgradePlansScreen() {
  const { t } = useApp();
  const type = useType();
  const navigation = useNavigation();
  const plans = useGetPlansQuery(undefined, { refetchOnMountOrArgChange: true });
  const subscription = useGetSubscriptionQuery(undefined, { refetchOnMountOrArgChange: true });
  const profile = useGetVendorProfileQuery(undefined, { refetchOnMountOrArgChange: true });
  const dashboard = useGetVendorDashboardQuery(undefined, { refetchOnMountOrArgChange: true });
  const [changeSubscription] = useChangeSubscriptionMutation();
  const [verify] = useGetMolliePaymentMutation();
  const busy = useRef(false);
  const [paying, setPaying] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState<{ plan: string; name: string; message: string } | null>(null);
  const current = subscriptionOf(subscription.data, profile.data, dashboard.data);
  const active = current?.planCode || subscriptionPlan(subscription.data) || 'free';
  const tx = (key: string) => t(b(key === 'month' ? 'maand' : 'Gratis', key));
  const cards = planCards(plans.data, tx);
  const failed = plans.isError || subscription.isError;
  const loading = plans.isLoading || subscription.isLoading;
  const refresh = () => { void plans.refetch(); void subscription.refetch(); };

  const reload = () => Promise.all([subscription.refetch(), profile.refetch(), dashboard.refetch(), plans.refetch()]);

  async function startChange(plan: string, name: string) {
    if (busy.current) return;
    busy.current = true;
    setPaying(plan);
    setError('');
    setNotice('');
    try {
      const preview = await previewPlanChange(plan, (body) => changeSubscription(body).unwrap());
      setConfirm({
        plan,
        name,
        message: changeConfirmMessage(preview.change.action, preview.change, name),
      });
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : t(b('Abonnement wijzigen is niet gelukt.', 'Could not preview this plan change.')));
    } finally {
      busy.current = false;
      setPaying('');
    }
  }

  async function confirmChange() {
    if (!confirm || busy.current) return;
    busy.current = true;
    setPaying(confirm.plan);
    setError('');
    try {
      const result = await applyPlanChange(
        confirm.plan,
        (body) => changeSubscription(body).unwrap(),
        (body) => verify(body).unwrap(),
      );
      setConfirm(null);
      await reload();
      if (result.refundedCents > 0) setNotice(t(b('Het kleine goedkeuringsbedrag is teruggestort.', 'The small approval amount has been refunded.')));
      if (result.status === 'failed') {
        setError(t(b('Betaling niet bevestigd. Probeer het opnieuw.', 'Payment was not confirmed. Please try again.')));
        return;
      }
      if (result.status === 'pending') {
        setError(t(b('Betaling nog niet bevestigd. Controleer de status opnieuw.', 'Payment is pending. Check the status again.')));
        return;
      }
      if (navigation.isFocused()) router.back();
    } catch {
      setError(t(b('Betaling kon niet worden gecontroleerd. Probeer het opnieuw.', 'Could not verify payment. Please try again.')));
    } finally {
      busy.current = false;
      setPaying('');
    }
  }

  return (
    <Screen loading={loading} canvas={palette.bg} header={<Header title={t(b('Abonnementen', 'Subscription plans'))} back />}
      footer={error ? <Notice tone="error" body={error} /> : notice ? <Notice tone="success" body={notice} /> : undefined}>
      <Text style={[styles.intro, { fontSize: type.body }]}>{t(b('Vergelijk abonnementen om volledige aanvragen te bekijken en voorstellen te sturen.', 'Compare plans to view full requests and send proposals.'))}</Text>
      {!loading && failed ? (
        <View style={styles.list}>
          <Notice tone="warning" body={t(b('Abonnementen laden mislukt.', 'Could not load plans.'))} />
          <Button variant="secondary" label={t(b('Opnieuw proberen', 'Retry'))} onPress={refresh} />
        </View>
      ) : null}
      {!failed && cards.map(({ code, name, price, features, summary, trialUntil, change }) => {
        const currentPlan = code === active;
        const action = change.action;
        const canChoose = !currentPlan && action !== 'none' && action !== 'cancel';
        return (
          <Card key={code}>
            <View style={styles.heading}>
              <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{name}</Text>
              {currentPlan ? <Text style={[styles.badge, { fontSize: type.caption }]}>{t(b('Huidig', 'Current plan'))}</Text> : null}
            </View>
            <Text style={[styles.price, { fontSize: type.cardTitle }]}>{price || t(b('Prijs niet beschikbaar', 'Price unavailable'))}</Text>
            {trialUntil ? <Text style={[styles.intro, { fontSize: type.secondary }]}>{t(b('Gratis tot', 'Free until'))} {formatDay(trialUntil) || trialUntil}</Text> : null}
            {summary ? <Text style={[styles.intro, { fontSize: type.secondary }]}>{summary}</Text> : null}
            {features.map((item, index) => <Text key={index} style={[styles.intro, { fontSize: type.secondary }]}>✓  {item}</Text>)}
            {canChoose ? (
              <Button label={actionLabel(action, t)}
                variant={code === 'gold' ? 'primary' : 'outline'} loading={paying === code}
                disabled={!!paying || plans.isFetching || subscription.isFetching}
                onPress={() => void startChange(code, name)} />
            ) : null}
          </Card>
        );
      })}
      <Modal visible={!!confirm} transparent animationType="fade" onRequestClose={() => setConfirm(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirm(null)} />
          <View style={styles.dialog}>
            <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{confirm?.name}</Text>
            <Text style={[styles.intro, { fontSize: type.secondary }]}>{confirm?.message}</Text>
            <Button label={t(b('Bevestigen', 'Confirm'))} loading={!!paying} onPress={() => void confirmChange()} />
            <Button label={t(b('Annuleren', 'Cancel'))} variant="secondary" onPress={() => setConfirm(null)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function actionLabel(action: string, t: (value: { nl: string; en: string }) => string) {
  if (action === 'trial') return t(b('Start trial', 'Start trial'));
  if (action === 'upgrade') return t(b('Upgrade', 'Upgrade'));
  if (action === 'downgrade') return t(b('Downgrade', 'Downgrade'));
  if (action === 'resume') return t(b('Hervatten', 'Resume'));
  if (action === 'free') return t(b('Naar gratis', 'Switch to Free'));
  return t(b('Kiezen', 'Choose'));
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  intro: { color: palette.inkSecondary },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontWeight: '700', color: palette.ink },
  price: { color: palette.accentDark, fontWeight: '700' },
  badge: { borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, color: palette.white, backgroundColor: palette.accentDark, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: palette.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: palette.surface, borderRadius: 18, padding: 18, gap: 10 },
});
