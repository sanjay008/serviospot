import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useGetPreferencesQuery, useGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { recordOf, serviceRadiusKm } from '@/api/mappers';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Stepper } from '@/flow2/components/Stepper';
import { palette } from '@/flow2/constants/theme';
import { validateDelivery } from '@/flow2/data/profileErrors';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

type GuestLimits = {
  min_delivery: string;
  max_delivery: string;
  min_pickup: string;
  max_pickup: string;
  min_onsite: string;
  max_onsite: string;
};

const DEFAULT_LIMITS: GuestLimits = {
  min_delivery: '10',
  max_delivery: '150',
  min_pickup: '5',
  max_pickup: '100',
  min_onsite: '30',
  max_onsite: '150',
};

function booleanValue(value: unknown) {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  return undefined;
}

function limitText(value: unknown, fallback: string) {
  if (value == null || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? String(number) : fallback;
}

export function DeliveryOptionsForm({ enabled }: { enabled: boolean }) {
  const { t, onboarding, patchOnboarding } = useApp();
  const tx = (en: string) => t({ en, nl: en });
  const type = useType();
  const onboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const prefsQuery = useGetPreferencesQuery(undefined, { skip: !enabled });
  const [saveVendorOnboarding, saveState] = useSaveVendorOnboardingMutation();
  const [delivery, setDelivery] = useState(onboarding.delivery);
  const [pickup, setPickup] = useState(onboarding.pickup);
  const [onsite, setOnsite] = useState(onboarding.onsite);
  const [guestLimits, setGuestLimits] = useState(DEFAULT_LIMITS);
  const [leadDays, setLeadDays] = useState(onboarding.leadDays);
  const [radiusKm, setRadiusKm] = useState(String(onboarding.radius || 25));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const data = recordOf(onboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? onboardingQuery.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const saved = data as Record<string, unknown>;
    const savedDelivery = booleanValue(saved.delivery);
    const savedPickup = booleanValue(saved.pickup);
    const savedOnsite = booleanValue(saved.onsite);
    // Saved delivery settings hydrate the profile editor after the query returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedDelivery !== undefined) setDelivery(savedDelivery);
    if (savedPickup !== undefined) setPickup(savedPickup);
    if (savedOnsite !== undefined) setOnsite(savedOnsite);
    if (typeof saved.lead_days === 'number') setLeadDays(saved.lead_days);
    setGuestLimits((current) => ({
      min_delivery: limitText(saved.min_delivery, current.min_delivery),
      max_delivery: limitText(saved.max_delivery, current.max_delivery),
      min_pickup: limitText(saved.min_pickup, current.min_pickup),
      max_pickup: limitText(saved.max_pickup, current.max_pickup),
      min_onsite: limitText(saved.min_onsite, current.min_onsite),
      max_onsite: limitText(saved.max_onsite, current.max_onsite),
    }));
  }, [onboardingQuery.data]);

  useEffect(() => {
    const prefs = recordOf(prefsQuery.data, 'preferences') ?? prefsQuery.data;
    const saved = recordOf(onboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? onboardingQuery.data;
    const prefsRadius = prefs && typeof prefs === 'object' ? (prefs as { radius_km?: unknown }).radius_km : undefined;
    const onboardingRadius = saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as { radius_km?: unknown }).radius_km : undefined;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRadiusKm(String(serviceRadiusKm(prefsRadius, onboardingRadius, onboarding.radius)));
  }, [onboarding.radius, onboardingQuery.data, prefsQuery.data]);

  const save = async () => {
    const issues = validateDelivery({ delivery, pickup, onsite }, guestLimits, radiusKm, tx);
    setErrors(issues);
    if (Object.keys(issues).length) {
      setNotice('');
      setError(Object.values(issues)[0] ?? '');
      return;
    }
    setError('');
    try {
      await saveVendorOnboarding({
        step: 3,
        delivery,
        pickup,
        onsite,
        radius_km: Number(radiusKm),
        lead_days: leadDays,
        min_delivery: delivery ? Number(guestLimits.min_delivery) : null,
        max_delivery: delivery ? Number(guestLimits.max_delivery) : null,
        min_pickup: pickup ? Number(guestLimits.min_pickup) : null,
        max_pickup: pickup ? Number(guestLimits.max_pickup) : null,
        min_onsite: onsite ? Number(guestLimits.min_onsite) : null,
        max_onsite: onsite ? Number(guestLimits.max_onsite) : null,
      }).unwrap();
      patchOnboarding({ delivery, pickup, onsite, leadDays });
      setNotice(tx('Delivery options saved.'));
    } catch (cause) {
      setNotice('');
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : tx('Could not save. Try again.'));
    }
  };

  return (
    <Card>
      <Text style={[styles.title, { fontSize: type.cardTitle }]}>{tx('Delivery options')}</Text>
      <Toggle title={tx('Do you deliver the food?')} value={delivery} onChange={setDelivery} />
      {delivery ? <GuestLimitInputs values={guestLimits} setValues={setGuestLimits} minKey="min_delivery" maxKey="max_delivery" errors={errors} tx={tx} /> : null}
      <Toggle title={tx('Can customers pick up the food?')} value={pickup} onChange={setPickup} />
      {pickup ? <GuestLimitInputs values={guestLimits} setValues={setGuestLimits} minKey="min_pickup" maxKey="max_pickup" errors={errors} tx={tx} /> : null}
      <Toggle title={tx('Do you serve food at the venue?')} value={onsite} onChange={setOnsite} />
      {onsite ? <GuestLimitInputs values={guestLimits} setValues={setGuestLimits} minKey="min_onsite" maxKey="max_onsite" errors={errors} tx={tx} /> : null}
      <Stepper label={tx('Minimum preparation time (days)')} value={leadDays} min={0} max={30} onChange={setLeadDays} />
      {notice ? <Notice tone="success" body={notice} /> : null}
      {error ? <Notice tone="error" body={error} /> : null}
      <Button label={tx('Save delivery options')} loading={saveState.isLoading} variant="secondary" onPress={() => void save()} />
    </Card>
  );
}

function Toggle({ title, value, onChange }: { title: string; value: boolean; onChange: (value: boolean) => void }) {
  const type = useType();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { fontSize: type.body }]}>{title}</Text>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ false: palette.line, true: palette.mintDark }} thumbColor={palette.surface} />
    </View>
  );
}

function GuestLimitInputs({
  values,
  setValues,
  minKey,
  maxKey,
  errors,
  tx,
}: {
  values: GuestLimits;
  setValues: (update: (current: GuestLimits) => GuestLimits) => void;
  minKey: keyof GuestLimits;
  maxKey: keyof GuestLimits;
  errors: Record<string, string>;
  tx: (value: string) => string;
}) {
  return (
    <View style={styles.limitRow}>
      <View style={styles.limitColumn}>
        <Input label={tx('Minimum guests')} required error={errors[minKey]} value={values[minKey]} onChangeText={(value) => setValues((current) => ({ ...current, [minKey]: value.replace(/\D/g, '') }))} keyboardType="number-pad" />
      </View>
      <View style={styles.limitColumn}>
        <Input label={tx('Maximum guests')} required error={errors[maxKey]} value={values[maxKey]} onChangeText={(value) => setValues((current) => ({ ...current, [maxKey]: value.replace(/\D/g, '') }))} keyboardType="number-pad" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: palette.ink, fontWeight: '700' },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { color: palette.ink, fontWeight: '700', flex: 1 },
  limitRow: { flexDirection: 'row', gap: 10 },
  limitColumn: { flex: 1 },
});
