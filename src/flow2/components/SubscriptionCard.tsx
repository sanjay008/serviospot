import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useCancelSubscriptionMutation, useGetMolliePaymentMutation, useGetPlansQuery, useGetSubscriptionQuery, useResumeSubscriptionMutation } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Notice } from '@/flow2/components/Notice';
import { palette, radius } from '@/flow2/constants/theme';
import { applyResume } from '@/payments/changePlan';
import { GoldPlanOffer } from '@/flow2/components/GoldPlanOffer';
import { goldOfferOf } from '@/payments/planCards';
import { dateLocale, euroFromCents, euroLabel, formatDay, subscriptionOf, trialOpen, type VendorSubscription } from '@/payments/subscription';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { useApp } from '@/flow2/state/app';

export function SubscriptionCard({
  sources,
  onReload,
}: {
  sources: unknown[];
  onReload?: () => void;
}) {
  const ui = useUiText();
  const { lang } = useApp();
  const type = useType();
  const subscriptionQuery = useGetSubscriptionQuery();
  const plansQuery = useGetPlansQuery();
  const current = subscriptionOf(subscriptionQuery.data, ...sources);
  const offer = goldOfferOf(plansQuery.data);
  const offerUntil = offer.until || (current?.planCode === 'gold' ? current.trialEndsAt : '') || '';
  const goldOffer = offer.open || (current?.planCode === 'gold' && trialOpen(offerUntil));
  const goldPrice = offer.priceCents ? `${euroLabel(offer.priceCents, lang)} / ${offer.interval || current?.billingInterval || '4 weeks'}` : '';
  const [cancelSubscription, cancelState] = useCancelSubscriptionMutation();
  const [resumeSubscription, resumeState] = useResumeSubscriptionMutation();
  const [verify] = useGetMolliePaymentMutation();
  const [confirmStop, setConfirmStop] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  if (!current) return null;

  const reload = () => {
    void subscriptionQuery.refetch();
    onReload?.();
  };

  const stop = async () => {
    setError('');
    try {
      await cancelSubscription().unwrap();
      setConfirmStop(false);
      setNotice(ui('Subscription stopped.'));
      reload();
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not stop the subscription. Try again.'));
    }
  };

  const resume = async () => {
    setError('');
    try {
      const result = await applyResume(() => resumeSubscription().unwrap(), (body) => verify(body).unwrap());
      if (result.status === 'failed') setError(ui('Payment was not completed.'));
      else if (result.status === 'pending') setNotice(ui('Payment is still pending.'));
      else setNotice(ui('Subscription resumed.'));
      reload();
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not resume the subscription. Try again.'));
    }
  };

  return (
    <Card>
      <Text style={[styles.title, { fontSize: type.cardTitle }]}>{current.planName || current.planCode || ui('Subscription')}</Text>
      <Text style={[styles.meta, { fontSize: type.small }]}>
        {[statusLabel(current, ui), goldOffer && current.planCode === 'gold' ? '' : priceLabel(current)].filter(Boolean).join(' · ')}
      </Text>
      {goldOffer ? <GoldPlanOffer name={current.planCode === 'gold' ? undefined : 'Gold'} until={offerUntil} label={offer.label} price={goldPrice} lang={lang} /> : null}
      {current.status === 'canceled' && current.endsAt ? (
        <Text style={[styles.meta, { fontSize: type.small }]}>{ui('Ends on {date}', { date: formatDay(current.endsAt) || current.endsAt })}</Text>
      ) : null}
      {current.pendingPlan ? (
        <Text style={[styles.meta, { fontSize: type.small }]}>
          {ui('Changes to {plan} on {date}', { plan: current.pendingPlan.name, date: formatDay(current.pendingPlan.startsAt) || current.pendingPlan.startsAt })}
        </Text>
      ) : null}
      {current.nextPaymentAt ? (
        <Text style={[styles.meta, { fontSize: type.small }]}>
          {ui('Next payment {amount} on {date}', { amount: euroFromCents(current.nextPaymentCents) || '', date: formatDay(current.nextPaymentAt, dateLocale(lang)) || current.nextPaymentAt })}
        </Text>
      ) : null}
      {notice ? <Notice tone="success" body={notice} /> : null}
      {error ? <Notice tone="error" body={error} /> : null}
      <View style={styles.actions}>
        {current.canChange || current.canUpgrade ? (
          <Button label={ui(current.canUpgrade ? 'Upgrade' : 'Change plan')} onPress={() => router.push('/vendor/plans')} />
        ) : null}
        {current.canCancel ? <Button variant="secondary" label={ui('Stop')} onPress={() => setConfirmStop(true)} /> : null}
        {current.canResume ? <Button label={ui('Resume')} loading={resumeState.isLoading} onPress={() => void resume()} /> : null}
      </View>
      <Modal visible={confirmStop} transparent animationType="fade" onRequestClose={() => setConfirmStop(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmStop(false)} />
          <View style={styles.dialog}>
            <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{ui('Stop subscription')}</Text>
            <Text style={[styles.meta, { fontSize: type.secondary }]}>
              {ui('Your plan stays active until {date}.', { date: formatDay(current.periodEnd) || current.periodEnd })}
            </Text>
            <Button label={ui('Stop')} variant="danger" loading={cancelState.isLoading} onPress={() => void stop()} />
            <Button label={ui('Cancel')} variant="secondary" onPress={() => setConfirmStop(false)} />
          </View>
        </View>
      </Modal>
    </Card>
  );
}

function statusLabel(current: VendorSubscription, ui: (key: string) => string) {
  if (current.status === 'trialing') return ui('Trial');
  if (current.status === 'past_due') return ui('Past due');
  if (current.status === 'canceled') return ui('Canceled');
  if (current.status === 'manual') return ui('Manual');
  if (current.status === 'active') return ui('Active');
  if (current.status === 'free') return ui('Free');
  return current.status;
}

function priceLabel(current: VendorSubscription) {
  if (current.priceCents == null || current.priceCents <= 0) return '';
  return `${euroFromCents(current.priceCents)} / ${current.billingInterval || '4 weeks'}`;
}

const styles = StyleSheet.create({
  title: { color: palette.ink, fontWeight: '700' },
  meta: { color: palette.inkSecondary },
  actions: { gap: 8, marginTop: 8 },
  backdrop: { flex: 1, backgroundColor: palette.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: palette.surface, borderRadius: radius.xl, padding: 18, gap: 10 },
});
