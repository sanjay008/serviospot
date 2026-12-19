import { router, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useCreateMolliePaymentMutation, useGetMolliePaymentMutation, useGetPlansQuery, useGetSubscriptionQuery } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { checkoutMode, confirmPlanPayment, type Checkout } from '@/payments/onboardingPlan';
import { planCards, subscriptionPlan } from '@/payments/planCards';

export default function UpgradePlansScreen() {
  const { t } = useApp();
  const type = useType();
  const navigation = useNavigation();
  const plans = useGetPlansQuery(undefined, { refetchOnMountOrArgChange: true });
  const subscription = useGetSubscriptionQuery(undefined, { refetchOnMountOrArgChange: true });
  const [create] = useCreateMolliePaymentMutation();
  const [verify] = useGetMolliePaymentMutation();
  const pending = useRef<Checkout | null>(null);
  const busy = useRef(false);
  const [pendingPlan, setPendingPlan] = useState('');
  const [paying, setPaying] = useState('');
  const [error, setError] = useState('');
  const active = subscriptionPlan(subscription.data) || 'free';
  const tx = (key: string) => t(b(key === 'month' ? 'maand' : 'Gratis', key));
  const cards = planCards(plans.data, tx);
  const mode = (data: unknown) => checkoutMode(data && typeof data === 'object' && 'payment' in data ? data : subscription.data);
  const ready = mode(plans.data) === 'checkout';
  const failed = plans.isError || subscription.isError;
  const loading = plans.isLoading || subscription.isLoading;
  const refresh = () => { void plans.refetch(); void subscription.refetch(); };

  async function pay(plan: Checkout['plan'], cents: number) {
    if (busy.current) return;
    busy.current = true;
    setPaying(plan);
    setError('');
    try {
      if (!pending.current) {
        const latest = await plans.refetch().unwrap();
        const price = planCards(latest, tx).find(item => item.code === plan)?.centsValue;
        if (mode(latest) !== 'checkout' || price !== cents || !(cents > 0)) {
          setError(t(b('Controleer de prijs en kies opnieuw.', 'Review the updated price and select your plan again.')));
          return;
        }
      }
      const result = await confirmPlanPayment(plan, pending,
        body => create(body).unwrap(), body => verify(body).unwrap());
      if (result === 'confirmed') {
        void subscription.refetch();
        if (navigation.isFocused()) router.back();
        return;
      }
      setError(result === 'pending' || result === 'open'
        ? t(b('Betaling nog niet bevestigd. Controleer de status opnieuw.', 'Payment is pending. Check the status again.'))
        : t(b('Betaling niet bevestigd. Probeer het opnieuw.', 'Payment was not confirmed. Please try again.')));
    } catch {
      setError(t(b('Betaling kon niet worden gecontroleerd. Probeer het opnieuw.', 'Could not verify payment. Please try again.')));
    } finally {
      busy.current = false;
      setPendingPlan(pending.current?.plan ?? '');
      setPaying('');
    }
  }

  return (
    <Screen loading={loading} canvas={palette.bg} header={<Header title={t(b('Abonnementen', 'Subscription plans'))} back />}
      footer={error ? <Notice tone="error" body={error} /> : undefined}>
      <Text style={[styles.intro, { fontSize: type.body }]}>{t(b('Vergelijk abonnementen om volledige aanvragen te bekijken en voorstellen te sturen.', 'Compare plans to view full requests and send proposals.'))}</Text>
      {!loading && (failed || !ready) ? (
        <View style={styles.list}>
          <Notice tone="warning" body={failed ? t(b('Abonnementen laden mislukt.', 'Could not load plans.')) : t(b('Online betalen is momenteel niet beschikbaar.', 'Online payment is currently unavailable.'))} />
          <Button variant="secondary" label={t(b('Opnieuw proberen', 'Retry'))} onPress={refresh} />
        </View>
      ) : null}
      {!failed && cards.map(({ code, name, price, centsValue, features, summary }) => {
        const current = code === active;
        const recommended = code === 'platinum';
        const retry = pendingPlan === code;
        const description = summary || (features.length ? '' : code === 'free'
          ? t(b('Bekijk een voorbeeld van passende aanvragen.', 'Preview matching requests.'))
          : t(b('Bekijk volledige aanvragen en stuur voorstellen.', 'View full requests and send proposals.')));
        return (
          <Card key={code} style={recommended && styles.highlight}>
            <View style={styles.heading}>
              <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{name}</Text>
              {current || recommended ? <Text style={[styles.badge, { fontSize: type.caption }]}>{current ? t(b('Huidig', 'Current plan')) : t(b('Aanbevolen', 'Recommended'))}</Text> : null}
            </View>
            <Text style={[styles.price, { fontSize: type.cardTitle }]}>{price || t(b('Prijs niet beschikbaar', 'Price unavailable'))}</Text>
            {description ? <Text style={[styles.intro, { fontSize: type.secondary }]}>{description}</Text> : null}
            {features.map((item, index) => <Text key={index} style={[styles.intro, { fontSize: type.secondary }]}>✓  {item}</Text>)}
            {code !== 'free' && !current && active !== 'platinum' ? (
              <Button label={retry ? t(b('Betaling controleren', 'Check payment')) : t(b('Betalen met Mollie', 'Pay with Mollie'))}
                variant={recommended ? 'primary' : 'outline'} loading={paying === code}
                disabled={!!paying || (!retry && (!ready || !!pendingPlan || !price || plans.isFetching || subscription.isFetching))}
                onPress={() => void pay(code, centsValue)} />
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  intro: { color: palette.inkSecondary },
  highlight: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontWeight: '700', color: palette.ink },
  price: { color: palette.accentDark, fontWeight: '700' },
  badge: { borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, color: palette.white, backgroundColor: palette.accentDark, fontWeight: '600' },
});
