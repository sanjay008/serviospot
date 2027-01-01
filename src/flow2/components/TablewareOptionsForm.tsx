import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useGetVendorOnboardingQuery, useGetVendorProfileQuery, useSaveVendorOnboardingMutation } from '@/api';
import { recordOf } from '@/api/mappers';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Notice } from '@/flow2/components/Notice';
import { palette, radius } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { optionText } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

const TABLEWARE_CODES = ['crockery_serving', 'glassware_cutlery', 'realware', 'plasticware', 'realWare', 'plasticWare', 'real', 'plastic'];

function booleanValue(value: unknown) {
  if (value === true || value === 1 || value === '1' || value === 'true' || value === 'yes') return true;
  if (value === false || value === 0 || value === '0' || value === 'false' || value === 'no') return false;
  return undefined;
}

function codesOf(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
}

function offerOptionsOf(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function TablewareOptionsForm({ enabled }: { enabled: boolean }) {
  const { t, lang, onboarding, patchOnboarding } = useApp();
  const tx = (en: string) => t({ en, nl: en });
  const type = useType();
  const options = useAppOptions();
  const onboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const [saveVendorOnboarding, saveState] = useSaveVendorOnboardingMutation();
  const [offers, setOffers] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const choices = options.rentalItems.filter((item) => TABLEWARE_CODES.includes(item.value));
  const tablewareChoices = choices.length ? choices : [
    { value: 'realware', label: { nl: 'Echt servies', en: 'Real tableware' } },
    { value: 'plasticware', label: { nl: 'Plastic servies', en: 'Plastic tableware' } },
  ];

  useEffect(() => {
    const data = recordOf(onboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? onboardingQuery.data;
    const profile = recordOf(profileQuery.data, 'profile', 'vendor', 'provider') ?? profileQuery.data;
    const saved = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
    const profileRecord = profile && typeof profile === 'object' && !Array.isArray(profile) ? profile as Record<string, unknown> : null;
    if (!saved && !profileRecord) return;
    const offerOptions = offerOptionsOf(saved?.offer_options) ?? offerOptionsOf(profileRecord?.offer_options);
    const rentals = codesOf(saved?.rental_items).length ? codesOf(saved?.rental_items) : codesOf(profileRecord?.rental_items).length ? codesOf(profileRecord?.rental_items) : onboarding.rentalItems;
    const tablewareRentals = rentals.filter((code) => TABLEWARE_CODES.includes(code));
    const flag = booleanValue(offerOptions?.tableware ?? saved?.tableware ?? profileRecord?.tableware);
    // Saved tableware settings hydrate the profile editor after the query returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOffers(flag ?? tablewareRentals.length > 0);
    setSelected(tablewareRentals);
  }, [onboarding.rentalItems, onboardingQuery.data, profileQuery.data]);

  const save = async () => {
    if (offers && !selected.length) {
      setNotice('');
      setError(tx('Choose the tableware customers can request.'));
      return;
    }
    setError('');
    const current = recordOf(onboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? onboardingQuery.data;
    const saved = current && typeof current === 'object' && !Array.isArray(current) ? current as Record<string, unknown> : {};
    const existing = codesOf(saved.rental_items).length ? codesOf(saved.rental_items) : onboarding.rentalItems;
    const kept = existing.filter((code) => !TABLEWARE_CODES.includes(code));
    const rental_items = offers ? [...kept, ...selected] : kept;
    try {
      await saveVendorOnboarding({
        step: 2,
        cuisine_regions: Array.isArray(saved.cuisine_regions) ? codesOf(saved.cuisine_regions) : onboarding.cuisineRegions,
        cuisines: Array.isArray(saved.cuisines) ? codesOf(saved.cuisines) : onboarding.cuisines,
        custom_cuisines: Array.isArray(saved.custom_cuisines) ? codesOf(saved.custom_cuisines) : onboarding.customCuisines,
        drink_offerings: Array.isArray(saved.drink_offerings) ? codesOf(saved.drink_offerings) : onboarding.drinkOfferings,
        service_offerings: Array.isArray(saved.service_offerings) ? codesOf(saved.service_offerings) : onboarding.serviceOfferings,
        rental_items,
        tableware: offers,
      }).unwrap();
      patchOnboarding({ rentalItems: rental_items });
      setNotice(tx('Tableware saved.'));
    } catch (cause) {
      setNotice('');
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : tx('Could not save. Try again.'));
    }
  };

  return (
    <Card>
      <Text style={[styles.title, { fontSize: type.cardTitle }]}>{tx('Tableware')}</Text>
      <View style={styles.row}>
        <Text style={[styles.label, { fontSize: type.body }]}>{tx('Do you offer tableware?')}</Text>
        <Switch accessibilityLabel={tx('Do you offer tableware?')} value={offers} onValueChange={setOffers} trackColor={{ false: palette.line, true: palette.mintDark }} thumbColor={palette.surface} />
      </View>
      {offers ? tablewareChoices.map((item) => {
        const checked = selected.includes(item.value);
        return (
          <Pressable key={item.value} accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => setSelected((current) => checked ? current.filter((code) => code !== item.value) : [...current, item.value])} style={[styles.choice, checked && styles.choiceOn]}>
            <Text style={[styles.choiceText, { fontSize: type.secondary }, checked && styles.choiceTextOn]}>{optionText(item.label, lang)}</Text>
          </Pressable>
        );
      }) : (
        <Text style={[styles.hint, { fontSize: type.small }]}>{tx('Customers will arrange their own tableware.')}</Text>
      )}
      {notice ? <Notice tone="success" body={notice} /> : null}
      {error ? <Notice tone="error" body={error} /> : null}
      <Button label={tx('Save tableware')} loading={saveState.isLoading} variant="secondary" onPress={() => void save()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { color: palette.ink, fontWeight: '700' },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { color: palette.ink, fontWeight: '700', flex: 1 },
  hint: { color: palette.muted, fontWeight: '600' },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface },
  choiceOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  choiceText: { color: palette.inkSecondary, fontWeight: '600' },
  choiceTextOn: { color: palette.accentDark, fontWeight: '700' },
});
