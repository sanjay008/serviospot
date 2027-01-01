import { requireOptionalNativeModule } from 'expo';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { market, PlaceSetting } from '@/components/MarketDesign';
import { Button } from '@/flow2/components/Button';
import { Icon } from '@/flow2/components/Icon';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { isPostcode, loadFirstSetupDone, saveFirstSetupDone } from '@/flow2/data/firstSetup';
import { emptyHomeFilter, FILTER_COPY, saveHomeFilter } from '@/flow2/data/homeFilters';
import { b, optionText } from '@/flow2/data/options';
import type { Lang } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { getSelectableLanguages } from '@/localization/i18n';

const LANGUAGE_LABELS: Record<Lang, string> = { nl: 'Nederlands', en: 'English', ar: 'العربية' };

export function FirstSetupGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadFirstSetupDone().then((done) => {
      if (!alive) return;
      setNeeded(!done);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  if (needed) return <FirstSetup onDone={() => setNeeded(false)} />;
  return children;
}

function FirstSetup({ onDone }: { onDone: () => void }) {
  const { t, lang, setLang } = useApp();
  const type = useType();
  const lists = useAppOptions();
  const languages = getSelectableLanguages();
  const [step, setStep] = useState(0);
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('');
  const [postcode, setPostcode] = useState('');
  const [lat, setLat] = useState<number>();
  const [lng, setLng] = useState<number>();
  const [cuisineRegion, setCuisineRegion] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const region = lists.cuisineRegions.find((item) => item.value === cuisineRegion);
  const titles = [
    t(b('Kies je taal', 'Choose your language')),
    t(b('Waar zoek je cateraars?', 'Where should we look for caterers?')),
    t(b('Welke keuken wil je zien?', 'Which cuisine do you want to see?')),
  ];
  const subtitles = [
    t(b('Nederlands is al geselecteerd. Je kunt dit later wijzigen.', 'Dutch is already selected. You can change this later.')),
    t(b('Vul een stad of postcode in, of gebruik GPS.', 'Enter a city or postcode, or use GPS.')),
    t(b('Kies eerst de hoofdcategorie, daarna de subcategorie.', 'Choose the main category first, then the subcategory.')),
  ];

  useEffect(() => {
    setLang('nl');
  }, [setLang]);

  const locationReady = Boolean(city.trim() || postcode.trim() || location.trim());
  const cuisineReady = Boolean(cuisineRegion) && (!region?.cuisines.length || Boolean(cuisine));

  const applyLocation = (value: string) => {
    setLocation(value);
    setError('');
    setLat(undefined);
    setLng(undefined);
    if (isPostcode(value)) {
      setPostcode(value.trim().toUpperCase());
      setCity('');
      return;
    }
    setCity(value);
    setPostcode('');
  };

  const locate = async () => {
    setError('');
    setLocating(true);
    try {
      if (!requireOptionalNativeModule('ExpoLocation')) {
        setError(t(FILTER_COPY.gpsFailed));
        return;
      }
      const Location = await import('expo-location');
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setError(t(FILTER_COPY.gpsDenied));
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const places = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      const nextCity = places[0]?.city || places[0]?.subregion || places[0]?.region || '';
      const nextPostcode = (places[0]?.postalCode || '').trim().toUpperCase();
      setCity(nextCity);
      setPostcode(nextPostcode);
      setLocation(nextPostcode || nextCity);
      setLat(position.coords.latitude);
      setLng(position.coords.longitude);
      if (!nextCity && !nextPostcode) setError(t(FILTER_COPY.gpsFailed));
    } catch {
      setError(t(FILTER_COPY.gpsFailed));
    } finally {
      setLocating(false);
    }
  };

  const next = async () => {
    setError('');
    if (step === 1 && !locationReady) {
      setError(t(b('Vul een stad of postcode in.', 'Enter a city or postcode.')));
      return;
    }
    if (step === 2 && !cuisineReady) {
      setError(cuisineRegion
        ? t(b('Kies een subcategorie.', 'Choose a subcategory.'))
        : t(b('Kies een keuken.', 'Choose a cuisine.')));
      return;
    }
    if (step < 2) {
      setStep((current) => current + 1);
      return;
    }
    setSaving(true);
    try {
      const typed = location.trim();
      const nextFilter = {
        ...emptyHomeFilter(),
        city: city.trim() || (isPostcode(typed) ? '' : typed),
        postcode: postcode.trim() || (isPostcode(typed) ? typed.toUpperCase() : ''),
        ...(lat != null && lng != null ? { lat, lng } : {}),
        cuisineRegion,
        cuisine,
      };
      await saveHomeFilter(nextFilter);
      await saveFirstSetupDone();
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const languageCards = useMemo(() => languages.map((item) => {
    const code = item.language_shortname as Lang;
    return { code, label: LANGUAGE_LABELS[code] || item.language_name };
  }), [languages]);

  return (
    <Screen
      canvas={palette.bg}
      footer={
        <View style={styles.footer}>
          {step > 0 ? <Button label={t(b('Vorige', 'Back'))} variant="secondary" onPress={() => { setError(''); setStep((current) => current - 1); }} style={market.backAction} /> : null}
          <Button
            label={step === 2 ? t(b('Aan de slag', 'Get started')) : t(b('Volgende', 'Next'))}
            loading={saving || locating}
            onPress={() => void next()}
            style={styles.next}
          />
        </View>
      }>
      <View style={[market.hero, styles.hero]}>
        <View style={styles.brandRow}>
          <PlaceSetting />
          <Text style={[styles.wordmark, { fontSize: type.sectionTitle }]}>ServioSpot</Text>
        </View>
        <Text style={[styles.stepCount, { fontSize: type.caption }]}>{t(b('Stap', 'Step'))} {step + 1} / 3</Text>
        <Text style={[styles.title, { fontSize: type.pageTitle, lineHeight: leading(type.pageTitle, 6) }]}>{titles[step]}</Text>
        <Text style={[styles.subtitle, { fontSize: type.body, lineHeight: leading(type.body, 6) }]}>{subtitles[step]}</Text>
        <View style={styles.dots}>
          {[0, 1, 2].map((index) => <View key={index} style={[styles.dot, index === step && styles.dotOn]} />)}
        </View>
      </View>

      {error ? <Text accessibilityRole="alert" style={[styles.error, { fontSize: type.caption }]}>{error}</Text> : null}

      {step === 0 ? (
        <View style={styles.stack}>
          {languageCards.map((item) => {
            const selected = lang === item.code;
            return (
              <Pressable
                key={item.code}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setLang(item.code)}
                style={[styles.choice, selected && styles.choiceOn]}>
                <Text style={[styles.choiceText, { fontSize: type.cardTitle }, selected && styles.choiceTextOn]}>{item.label}</Text>
                {selected ? <Icon name="check" color={palette.accentDark} size={18} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {step === 1 ? (
        <View style={[market.panel, styles.panel]}>
          <Text style={[styles.label, { fontSize: type.label }]}>{t(FILTER_COPY.locationHint)}</Text>
          <View style={styles.locationRow}>
            <TextInput
              value={location}
              onChangeText={applyLocation}
              placeholder={t(b('bijv. Utrecht of 3511 AB', 'e.g. Utrecht or 3511 AB'))}
              placeholderTextColor={palette.mutedSoft}
              autoCapitalize="characters"
              style={[styles.input, { fontSize: type.input }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="GPS" disabled={locating} onPress={() => void locate()} style={styles.gpsBtn}>
              <Icon name="pin" size={16} color={palette.accentDark} />
              <Text style={styles.gpsText}>{locating ? t(FILTER_COPY.locating) : 'GPS'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.stack}>
          <Text style={[styles.label, { fontSize: type.label }]}>{t(b('Hoofdcategorie', 'Main category'))}</Text>
          <View style={styles.chips}>
            {lists.cuisineRegions.map((item) => {
              const selected = cuisineRegion === item.value;
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => { setCuisineRegion(selected ? '' : item.value); setCuisine(''); setError(''); }}
                  style={[styles.chip, selected && styles.chipOn]}>
                  <Text style={[styles.chipText, selected && styles.chipTextOn]}>{optionText(item.label, lang)}</Text>
                </Pressable>
              );
            })}
          </View>
          {cuisineRegion ? (
            <>
              <Text style={[styles.label, { fontSize: type.label }]}>{t(b('Subcategorie', 'Subcategory'))}</Text>
              <View style={styles.chips}>
                {(region?.cuisines ?? []).map((item) => {
                  const selected = cuisine === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => { setCuisine(selected ? '' : item.value); setError(''); }}
                      style={[styles.chip, selected && styles.chipOn]}>
                      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{optionText(item.label, lang)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginBottom: spacing.md },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordmark: { color: palette.white, fontWeight: '800' },
  stepCount: { color: palette.mint, fontWeight: '700', marginTop: 8 },
  title: { color: palette.white, fontWeight: '800' },
  subtitle: { color: '#D5E4DF' },
  dots: { flexDirection: 'row', gap: 6, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3E5C58' },
  dotOn: { width: 22, backgroundColor: palette.saffron },
  stack: { gap: 10, paddingBottom: 12 },
  choice: {
    minHeight: 56,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  choiceOn: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  choiceText: { color: palette.ink, fontWeight: '700' },
  choiceTextOn: { color: palette.accentDark },
  panel: { padding: 16, gap: 10 },
  label: { color: palette.ink, fontWeight: '700' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    color: palette.ink,
    backgroundColor: palette.surfaceRaised,
  },
  gpsBtn: {
    height: 48,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.accentMid,
    backgroundColor: palette.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsText: { color: palette.accentDark, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  chipText: { color: palette.inkSecondary, fontWeight: '600' },
  chipTextOn: { color: palette.accentDark, fontWeight: '700' },
  error: { color: palette.danger, fontWeight: '600', marginBottom: 10 },
  footer: { flexDirection: 'row', gap: 10 },
  next: { flex: 1 },
});
