import { router } from 'expo-router';
import { useState } from 'react';

import { API_ENABLED, useGetAppOptionsQuery, useGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { VendorDishes } from '@/flow2/components/VendorDishes';
import { useAppOptions } from '@/flow2/data/appOptions';
import {
  dishNameError, foodCategories, hasFood, menuRecord, menuSnapshot, profileDishGroups,
  profileMenuOfferings, saveMenu, verifyMenuSave, type DishGroup,
} from '@/flow2/data/vendorDishes';
import { useApp } from '@/flow2/state/app';
import { useApp as useSession } from '@/state/store';

export default function ProfileDishesScreen() {
  const { t, lang } = useApp();
  const { session, restored } = useSession();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const profile = useGetVendorOnboardingQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  const options = useGetAppOptionsQuery(lang, { skip: !enabled });
  const types = foodCategories(useAppOptions().dishTypes);
  const [save] = useSaveVendorOnboardingMutation();
  const [draft, setDraft] = useState<DishGroup[]>();
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const data = profile.data ?? {};
  const groups = draft ?? profileDishGroups(data);
  const offerings = profileMenuOfferings(data);
  const loading = !restored || options.isLoading || (draft === undefined && profile.isFetching);
  const unavailable = !enabled || !types.length || !profile.data || (profile.isError && draft === undefined);
  const hasCuisine = hasFood(offerings.cuisines, offerings.custom_cuisines);

  const submit = async () => {
    if (saving || !draft) return;
    const snapshot = menuSnapshot(draft);
    for (const group of snapshot) {
      const invalid = group.items.findIndex((_, i) => dishNameError(group.items, i));
      if (invalid >= 0) {
        setError(t(dishNameError(group.items, invalid)));
        setSelected(group.type_code);
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const reply = await saveMenu(snapshot, lang, offerings, (request) => save(request).unwrap());
      const verified = await verifyMenuSave(menuRecord(reply), snapshot, async () => menuRecord(await profile.refetch().unwrap()));
      if (!verified.groups) {
        setError(t({ en: 'The server did not confirm your dishes. Please try again.', nl: 'De server heeft je gerechten niet bevestigd. Probeer het opnieuw.' }));
        return;
      }
      router.back();
    } catch (cause) {
      const errors = fieldErrorsOf(cause);
      setFields(errors);
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : '';
      const itemKey = Object.keys(errors).find((key) => /^dish_groups\.\d+\.items\.\d+\.name$/.test(key));
      if (itemKey) {
        const group = snapshot[Number(itemKey.split('.')[1])];
        if (group) setSelected(group.type_code);
      }
      setError(Object.values(errors)[0] || message || t('Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen loading={loading} header={<Header title={t('Dishes')} back />}
      footer={!loading && !unavailable && hasCuisine ? (
        <>
          {!!error && <Notice tone="error" body={error} />}
          <Button label={t('Save changes')} disabled={!draft} loading={saving} onPress={() => void submit()} />
        </>
      ) : undefined}>
      {unavailable ? (
        <Card>
          <Notice tone="error" body={t({ en: 'Could not load your dishes.', nl: 'Je gerechten konden niet worden geladen.' })} />
          {enabled && <Button label={t('Try again')} onPress={() => { void profile.refetch(); void options.refetch(); }} />}
        </Card>
      ) : !hasCuisine ? (
        <Card>
          <Notice tone="info" body={t({ en: 'Choose a cuisine before adding dishes.', nl: 'Kies eerst een keuken om gerechten toe te voegen.' })} />
          <Button label={t('Cuisine & offerings')} onPress={() => router.push('/vendor/complete-profile?step=services')} />
        </Card>
      ) : (
        <Card>
          <VendorDishes types={types} groups={groups} selectedCode={selected} setSelectedCode={setSelected}
            errors={fields} saving={saving} preview={false}
            onChange={(next) => { setDraft(next); setFields({}); setError(''); }} />
        </Card>
      )}
    </Screen>
  );
}
