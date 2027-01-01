import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAddCatalogOptionMutation, useGetAppOptionsQuery, useGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { isUpgradeRequired, planFeaturesOf, serviceGroupsOf } from '@/payments/planFeatures';
import { palette, radius } from '@/flow2/constants/theme';
import { mergeAppOptions, useAppOptions, type AppChoice } from '@/flow2/data/appOptions';
import { catalogChoices, catalogErrorOf, catalogLang, catalogNameIssue, catalogOptionOf, isCatalogGroup, type CatalogGroup } from '@/flow2/data/catalogOption';
import { profileErrors } from '@/flow2/data/profileErrors';
import { activeOfferings, categories, initialSections, toggle, toggleRegion, type OfferingDraft } from '@/flow2/data/profileOfferings';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { Button } from './Button';
import { Card } from './Card';
import { CatalogAddDialog } from './CatalogAddDialog';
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

const FOCUS_PAGES = ['cuisine_regions', 'drink_offerings', 'service_offerings', 'rental_items'] as const;
type FocusPage = typeof FOCUS_PAGES[number];
function isCatalogPage(id?: string): id is CatalogGroup {
  return isCatalogGroup(id);
}

function focusOf(value?: string): FocusPage | undefined {
  if (value === 'cuisine' || value === 'cuisines') return 'cuisine_regions';
  if (value === 'drinks') return 'drink_offerings';
  if (value === 'services' || value === 'service') return 'service_offerings';
  if (value === 'rentals') return 'rental_items';
  return FOCUS_PAGES.includes(value as FocusPage) ? value as FocusPage : undefined;
}

function sectionsForFocus(draft: OfferingDraft, focus?: FocusPage) {
  const sections = initialSections(draft);
  if (focus === 'cuisine_regions' && !sections.includes('foods_drinks')) sections.push('foods_drinks');
  if (focus === 'drink_offerings' && !sections.includes('drinks')) sections.push('drinks');
  if (focus === 'service_offerings' && !sections.includes('service')) sections.push('service');
  if (focus === 'rental_items' && !sections.includes('rentals')) sections.push('rentals');
  return sections;
}

export function ProfileOfferings({ initial, focus: focusParam }: { initial: OfferingDraft; focus?: string }) {
  const focus = focusOf(focusParam);
  const { t, lang } = useApp();
  const type = useType();
  const options = useAppOptions();
  const optionsQuery = useGetAppOptionsQuery(lang);
  const scroll = useRef<ScrollView>(null);
  const [save, { isLoading }] = useSaveVendorOnboardingMutation();
  const [addCatalogOption, addState] = useAddCatalogOptionMutation();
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
  const [sections, setSections] = useState(() => sectionsForFocus(draft, focus));
  const [current, setCurrent] = useState(focus ?? 'offerings');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addError, setAddError] = useState('');
  const selection = activeOfferings(draft, sections);
  const regions = options.cuisineRegions.filter((region) => selection.cuisine_regions.includes(region.value));
  const pages: Page[] = [];

  if (!focus) {
    pages.push({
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
    });
  }

  if (!focus || focus === 'cuisine_regions') {
    if (sections.includes('foods_drinks') || focus === 'cuisine_regions') {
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
  }

  const groups = {
    drink_offerings: [t('Drinks'), options.drinkOfferings, t({ en: 'Choose at least one drink.', nl: 'Kies minstens één drank.' })],
    service_offerings: [t('Services'), options.serviceOfferings, t({ en: 'Choose at least one service.', nl: 'Kies minstens één dienst.' })],
    rental_items: [t('Rentals'), options.rentalItems, t({ en: 'Choose at least one rental item.', nl: 'Kies minstens één verhuurartikel.' })],
  } as const;
  for (const [section, id] of Object.entries(categories)) {
    if (focus && focus !== id) continue;
    if (!focus && !sections.includes(section)) continue;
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
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/vendor/(tabs)/more');
  };
  const back = () => {
    if (isLoading) return;
    if (previous && !saved) return go(previous);
    leave();
  };

  const showFailure = (reply: unknown) => {
    const fields = profileErrors(fieldErrorsOf(reply), selection.cuisines, regions);
    const key = Object.keys(fields)[0];
    if (!key) return false;
    const target = pages.find((item) => item.id === key || (key === 'cuisines' && item.id.startsWith('cuisines.')));
    setEditing(true);
    go(target?.id ?? (key === 'cuisines' && (sections.includes('foods_drinks') || focus === 'cuisine_regions') ? 'cuisine_regions' : pages[0]?.id ?? 'offerings'), t(fields[key]));
    return true;
  };
  const missing = pages.find((item) => item.required && !item.selected.length);
  const lastPage = index === pages.length - 1;
  const reviewNext = editing ? !missing : lastPage;
  const persist = async () => {
    if (missing) return go(missing.id, missing.required);
    try {
      const reply = await save({ step: 2, ...selection }).unwrap();
      if (!showFailure(reply)) {
        if (focus) leave();
        else {
          go('review');
          setSaved(true);
        }
      }
    } catch (cause) {
      if (!showFailure(cause)) {
        const message = isUpgradeRequired(cause)
          ? t({ en: 'Upgrade your plan or remove extra services.', nl: 'Upgrade je abonnement of verwijder extra diensten.' })
          : t({ en: 'Could not save. Your selections are still here. Try again.', nl: 'Opslaan is niet gelukt. Je keuzes staan er nog. Probeer het opnieuw.' });
        if (focus) setError(message);
        else go('review', message);
      }
    }
  };
  const advance = async () => {
    if (saved) return leave();
    if (page) {
      if (page.required && !page.selected.length) return setError(page.required);
      if (focus) {
        if (!lastPage) return go(pages[index + 1].id);
        return persist();
      }
      if (editing) return go(missing?.id ?? 'review');
      return go(pages[index + 1]?.id ?? 'review');
    }
    return persist();
  };
  const step = t({ en: `Step ${index + 1} of ${count}`, nl: `Stap ${index + 1} van ${count}` });
  const summary = (item: Page) => item.selected.map((code) => {
    const choice = item.choices.find((option) => option.value === code);
    return choice ? t(choice.label) : code;
  }).join(', ');
  const headerTitle = page?.title || t('Cuisine & offerings');
  const canAddOption = Boolean(page && isCatalogPage(page.id) && !saved);
  const closeAdd = () => {
    if (addState.isLoading) return;
    setAddOpen(false);
    setAddName('');
    setAddError('');
  };
  const submitAdd = async () => {
    if (!page || !isCatalogPage(page.id) || addState.isLoading) return;
    const name = addName.trim();
    const issue = catalogNameIssue(name);
    if (issue === 'short') {
      setAddError(t({ en: 'Enter a name with at least 2 characters.', nl: 'Vul een naam in van minstens 2 tekens.' }));
      return;
    }
    if (issue === 'long') {
      setAddError(t({ en: 'Use a name of 80 characters or fewer.', nl: 'Gebruik een naam van maximaal 80 tekens.' }));
      return;
    }
    if (issue === 'punctuation') {
      setAddError(t({ en: 'Enter a name with letters or numbers.', nl: 'Vul een naam in met letters of cijfers.' }));
      return;
    }
    setAddError('');
    const optionLang = catalogLang(lang);
    try {
      const reply = await addCatalogOption({ group: page.id, name, lang: optionLang }).unwrap();
      const option = catalogOptionOf(reply);
      if (!option) {
        setAddError(t({ en: 'Could not add this option. Try again.', nl: 'Deze optie kon niet worden toegevoegd. Probeer het opnieuw.' }));
        return;
      }
      const refreshed = await optionsQuery.refetch();
      const found = catalogChoices(mergeAppOptions(refreshed.data), page.id).find((choice) => choice.value === option.code);
      const code = found?.value ?? option.code;
      const nextDraft = draft[page.id].includes(code) ? draft : { ...draft, [page.id]: [...draft[page.id], code] };
      setDraft(nextDraft);
      setAddOpen(false);
      setAddName('');
      setAddError('');
      try {
        const savedReply = await save({ step: 2, ...activeOfferings(nextDraft, sections) }).unwrap();
        if (showFailure(savedReply)) return;
      } catch (saveCause) {
        if (!showFailure(saveCause)) {
          setError(t({ en: 'The option was added, but your profile could not be saved. Try again.', nl: 'De optie is toegevoegd, maar je profiel kon niet worden opgeslagen. Probeer het opnieuw.' }));
        }
      }
    } catch (cause) {
      setAddError(catalogErrorOf(cause, t({ en: 'Could not add this option. Try again.', nl: 'Deze optie kon niet worden toegevoegd. Probeer het opnieuw.' })));
    }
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

  return (
    <Screen scrollRef={scroll}
      header={<Header title={focus ? headerTitle : t('Cuisine & offerings')} subtitle={saved || focus ? undefined : step} back onBack={back}
        right={canAddOption ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t({ en: 'Add option', nl: 'Optie toevoegen' })}
            onPress={() => { setAddError(''); setAddOpen(true); }}
            style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}>
            <Icon name="plus" color={palette.white} size={21} />
          </Pressable>
        ) : undefined} />}
      footer={
        <View style={styles.footer}>
          {extraServices ? <Notice tone="warning" body={t({ en: 'Some selected services are hidden from customers. Upgrade your plan or remove extra services.', nl: 'Sommige gekozen diensten zijn verborgen voor klanten. Upgrade je abonnement of verwijder extra diensten.' })} /> : null}
          {!!error && <View accessibilityRole="alert"><Notice tone="error" body={error} /></View>}
          <View style={styles.actions}>
            {index > 0 && !saved && <Button variant="secondary" label={t('Back')} disabled={isLoading} onPress={back} />}
            <Button style={styles.flex} loading={isLoading} onPress={() => void advance()}
              label={saved ? t('Done') : page ? (focus ? (lastPage ? t('Save') : t('Next')) : (reviewNext ? t({ en: 'Review', nl: 'Controleren' }) : t('Next'))) : t('Save cuisine & offerings')} />
          </View>
        </View>
      }>
      {!focus ? <View style={styles.track}><View style={[styles.fill, { width: `${100 * (index + 1) / count}%` }]} /></View> : null}
      {page ? (
        <Card key={page.id}>
          {!focus ? <Text style={[styles.heading, { fontSize: type.cardTitle }]}>{page.title}</Text> : null}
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
      <CatalogAddDialog
        visible={addOpen}
        title={t({ en: 'Add option', nl: 'Optie toevoegen' })}
        hint={t({
          en: 'This option becomes available for everyone. We review new options for duplicates and may rename them.',
          nl: 'Deze optie wordt voor iedereen beschikbaar. We controleren nieuwe opties op duplicaten en kunnen de naam aanpassen.',
        })}
        nameLabel={t({ en: 'Option name', nl: 'Naam van de optie' })}
        placeholder={t({ en: 'e.g. Mocktails', nl: 'bijv. Mocktails' })}
        addLabel={t({ en: 'Add', nl: 'Toevoegen' })}
        cancelLabel={t({ en: 'Cancel', nl: 'Annuleren' })}
        name={addName}
        error={addError}
        loading={addState.isLoading || isLoading}
        onChangeName={(value) => { setAddName(value); setAddError(''); }}
        onSubmit={() => void submitAdd()}
        onClose={closeAdd}
      />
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
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, minHeight: 52, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line },
  checked: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center' },
  filled: { backgroundColor: palette.accentDark, borderColor: palette.accentDark },
  edit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  editText: { color: palette.accentDark, fontWeight: '700' },
  addButton: { width: 40, height: 40, borderRadius: radius.full, borderWidth: 2, borderColor: palette.accentDark, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  addButtonPressed: { opacity: 0.82, transform: [{ scale: 0.96 }] },
});
