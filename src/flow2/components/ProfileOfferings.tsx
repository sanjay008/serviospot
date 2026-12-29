import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { isUpgradeRequired, planFeaturesOf, serviceGroupsOf } from '@/payments/planFeatures';
import { palette } from '@/flow2/constants/theme';
import { useAppOptions, type AppChoice } from '@/flow2/data/appOptions';
import { profileErrors } from '@/flow2/data/profileErrors';
import { activeOfferings, categories, initialSections, toggle, toggleRegion, type OfferingDraft } from '@/flow2/data/profileOfferings';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { Button } from './Button';
import { Card } from './Card';
import { Header } from './Header';
import { Icon } from './Icon';
import { Notice } from './Notice';
import { Screen } from './Screen';

type Page = {
  id: string;
  title: string;
  hint: string;
  choices: AppChoice[];
  selected: string[];
  select: (code: string) => void;
  required?: string;
};

export function ProfileOfferings({ initial }: { initial: OfferingDraft }) {
  const { t } = useApp();
  const type = useType();
  const options = useAppOptions();
  const scroll = useRef<ScrollView>(null);
  const [save, { isLoading }] = useSaveVendorOnboardingMutation();
  const onboardingQuery = useGetVendorOnboardingQuery();
  const maxServices = planFeaturesOf(onboardingQuery.data).maxServices;
  const savedGroups = serviceGroupsOf(onboardingQuery.data);
  const extraServices = savedGroups.hasVisible && savedGroups.services.length > savedGroups.visibleServices.length;
  const [draft, setDraft] = useState(() => ({
    ...initial,
    cuisine_regions: initial.cuisine_regions.length ? initial.cuisine_regions : options.cuisineRegions
      .filter((region) => region.cuisines.some((item) => initial.cuisines.includes(item.value)))
      .map((region) => region.value),
  }));
  const [sections, setSections] = useState(() => initialSections(draft));
  const [current, setCurrent] = useState('offerings');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const selection = activeOfferings(draft, sections);
  const regions = options.cuisineRegions.filter((region) => selection.cuisine_regions.includes(region.value));
  const pages: Page[] = [{
    id: 'offerings',
    title: t('What do you provide?'),
    hint: t({ en: 'Choose all that apply. Next, choose what you offer in each category.', nl: 'Kies alle categorieën die bij je passen. Daarna kies je per categorie wat je aanbiedt.' }),
    choices: options.onboardingSections.filter(({ value }) => value === 'foods_drinks' || Object.hasOwn(categories, value))
      .map((choice) => choice.value === 'foods_drinks' ? { ...choice, label: { en: 'Food & cuisines', nl: 'Eten en keukens', ar: 'الطعام والمطابخ' } } : choice),
    selected: sections,
    select: (code) => {
      if (!sections.includes(code) && maxServices != null && sections.length >= maxServices) {
        setError(t({ en: 'Your plan allows a limited number of services. Upgrade or remove extra services.', nl: 'Je abonnement staat een beperkt aantal diensten toe. Upgrade of verwijder extra diensten.' }));
        return;
      }
      setSections(toggle(sections, code));
    },
    required: t({ en: 'Choose at least one category to continue.', nl: 'Kies minstens één categorie om verder te gaan.' }),
  }];

  if (sections.includes('foods_drinks')) {
    pages.push({
      id: 'cuisine_regions',
      title: t('Cuisine regions'),
      hint: t({ en: 'Choose the regions you cook from.', nl: 'Kies de regio’s waarvan je keukens aanbiedt.' }),
      required: draft.custom_cuisines.length ? undefined : t({ en: 'Choose at least one region.', nl: 'Kies minstens één regio.' }),
      choices: options.cuisineRegions,
      selected: draft.cuisine_regions,
      select: (code) => setDraft(toggleRegion(draft, code, options.cuisineRegions)),
    });
    for (const region of regions) {
      pages.push({
        id: 'cuisines.' + region.value,
        title: t(region.label),
        hint: t({ en: 'Which cuisines do you offer in this region?', nl: 'Welke keukens uit deze regio bied je aan?' }),
        choices: region.cuisines,
        selected: draft.cuisines.filter((code) => region.cuisines.some((item) => item.value === code)),
        select: (code) => setDraft({ ...draft, cuisines: toggle(draft.cuisines, code) }),
        required: t({ en: 'Choose a cuisine or go back and remove this region.', nl: 'Kies een keuken of ga terug en verwijder deze regio.' }),
      });
    }
  }

  const groups = {
    drink_offerings: [t('Drinks'), options.drinkOfferings, t({ en: 'Choose at least one drink.', nl: 'Kies minstens één drank.' })],
    service_offerings: [t('Services'), options.serviceOfferings, t({ en: 'Choose at least one service.', nl: 'Kies minstens één dienst.' })],
    rental_items: [t('Rentals'), options.rentalItems, t({ en: 'Choose at least one rental item.', nl: 'Kies minstens één verhuurartikel.' })],
  } as const;
  for (const [section, id] of Object.entries(categories)) {
    if (!sections.includes(section)) continue;
    const [title, choices, required] = groups[id];
    pages.push({
      id, title, choices, selected: draft[id], required,
      hint: t({ en: 'Select all the options you offer.', nl: 'Kies alle opties die je aanbiedt.' }),
      select: (code) => setDraft({ ...draft, [id]: toggle(draft[id], code) }),
    });
  }

  const index = current === 'review' ? pages.length : Math.max(0, pages.findIndex((item) => item.id === current));
  const page = pages[index];
  const count = pages.length + 1;
  const go = useCallback((id: string, message = '') => {
    setCurrent(id);
    setError(message);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);
  const previous = pages[index - 1]?.id;
  const back = () => {
    if (isLoading) return;
    if (previous && !saved) return go(previous);
    if (router.canGoBack()) router.back();
    else router.replace('/vendor/(tabs)/more');
  };
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isLoading) return true;
      if (!previous || saved) return false;
      go(previous);
      return true;
    });
    return () => subscription.remove();
  }, [previous, isLoading, saved, go]));

  const showFailure = (reply: unknown) => {
    const fields = profileErrors(fieldErrorsOf(reply), selection.cuisines, regions);
    const key = Object.keys(fields)[0];
    if (!key) return false;
    const target = pages.find((item) => item.id === key || (key === 'cuisines' && item.id.startsWith('cuisines.')));
    setEditing(true);
    go(target?.id ?? (key === 'cuisines' && sections.includes('foods_drinks') ? 'cuisine_regions' : 'offerings'), t(fields[key]));
    return true;
  };
  const missing = pages.find((item) => item.required && !item.selected.length);
  const reviewNext = editing ? !missing : index === pages.length - 1;
  const advance = async () => {
    if (saved) return back();
    if (page) {
      if (page.required && !page.selected.length) return setError(page.required);
      if (editing) {
        return go(missing?.id ?? 'review');
      }
      return go(pages[index + 1]?.id ?? 'review');
    }
    if (missing) return go(missing.id, missing.required);
    try {
      const reply = await save({ step: 2, ...selection }).unwrap();
      if (!showFailure(reply)) {
        go('review');
        setSaved(true);
      }
    } catch (cause) {
      if (!showFailure(cause)) go('review', isUpgradeRequired(cause)
        ? t({ en: 'Upgrade your plan or remove extra services.', nl: 'Upgrade je abonnement of verwijder extra diensten.' })
        : t({ en: 'Could not save. Your selections are still here. Try again.', nl: 'Opslaan is niet gelukt. Je keuzes staan er nog. Probeer het opnieuw.' }));
    }
  };
  const step = t({ en: `Step ${index + 1} of ${count}`, nl: `Stap ${index + 1} van ${count}` });
  const summary = (item: Page) => item.selected.map((code) => {
    const choice = item.choices.find((option) => option.value === code);
    return choice ? t(choice.label) : code;
  }).join(', ');

  return (
    <Screen scrollRef={scroll}
      header={<Header title={t('Cuisine & offerings')} subtitle={saved ? undefined : step} back onBack={back} />}
      footer={
        <View style={styles.footer}>
          {extraServices ? <Notice tone="warning" body={t({ en: 'Some selected services are hidden from customers. Upgrade your plan or remove extra services.', nl: 'Sommige gekozen diensten zijn verborgen voor klanten. Upgrade je abonnement of verwijder extra diensten.' })} /> : null}
          {!!error && <View accessibilityRole="alert"><Notice tone="error" body={error} /></View>}
          <View style={styles.actions}>
            {index > 0 && !saved && <Button variant="secondary" label={t('Back')} disabled={isLoading} onPress={back} />}
            <Button style={styles.flex} loading={isLoading} onPress={() => void advance()}
              label={saved ? t('Done') : page ? (reviewNext ? t({ en: 'Review', nl: 'Controleren' }) : t('Next')) : t('Save cuisine & offerings')} />
          </View>
        </View>
      }>
      <View style={styles.track}><View style={[styles.fill, { width: `${100 * (index + 1) / count}%` }]} /></View>
      {page ? (
        <Card key={page.id}>
          <Text style={[styles.heading, { fontSize: type.cardTitle }]}>{page.title}</Text>
          <Text style={[styles.hint, { fontSize: type.secondary }]}>{page.hint}</Text>
          {!page.choices.length && <Notice tone="info" body={t({ en: 'No options available', nl: 'Geen opties beschikbaar' })} />}
          {page.choices.length > 0 && <Text style={styles.hint}>{page.selected.length} {t('selected')}</Text>}
          {page.choices.map(({ value, label }) => {
            const checked = page.selected.includes(value);
            return (
              <Pressable key={value} accessibilityRole="checkbox" accessibilityState={{ checked }}
                onPress={() => { setError(''); page.select(value); }}
                style={[styles.choice, checked && styles.checked]}>
                <Text style={[styles.label, { fontSize: type.secondary }]}>{t(label)}</Text>
                <View style={[styles.box, checked && styles.filled]}>
                  {checked && <Icon name="check" color={palette.white} size={15} />}
                </View>
              </Pressable>
            );
          })}
        </Card>
      ) : (
        <>
          {saved ? <Notice tone="success" body={t('Cuisine and offerings saved.')} /> :
            <Text style={[styles.heading, { fontSize: type.cardTitle }]}>{t({ en: 'Check your selections', nl: 'Controleer je keuzes' })}</Text>}
          {pages.map((item) => (
            <Card key={item.id}>
              <View style={styles.actions}>
                <Text style={[styles.label, { fontSize: type.secondary }]}>{item.title}</Text>
                {!saved && <Pressable accessibilityRole="button" accessibilityLabel={t('Edit') + ' ' + item.title}
                  disabled={isLoading} onPress={() => { setEditing(true); go(item.id); }} style={styles.edit}>
                  <Text style={styles.editText}>{t('Edit')}</Text>
                </Pressable>}
              </View>
              <Text style={[styles.hint, { fontSize: type.secondary }]}>{summary(item) || t({ en: 'None selected', nl: 'Niets geselecteerd' })}</Text>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { gap: 8, paddingVertical: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { height: 5, backgroundColor: palette.line, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 5, backgroundColor: palette.accent },
  heading: { fontWeight: '800', color: palette.ink },
  hint: { color: palette.muted, lineHeight: 21 },
  label: { flex: 1, fontWeight: '700', color: palette.ink },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: palette.line },
  checked: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center' },
  filled: { backgroundColor: palette.accentDark, borderColor: palette.accentDark },
  edit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  editText: { color: palette.accentDark, fontWeight: '700' },
});
