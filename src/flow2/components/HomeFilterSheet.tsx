import { requireOptionalNativeModule } from 'expo';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_ENABLED, useGetAppOptionsQuery } from '@/api';
import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { isPostcode } from '@/flow2/data/firstSetup';
import {
  emptyHomeFilter,
  emptyHomeFilterOptions,
  FILTER_COPY,
  homeFilterOptionsFromApi,
  loadHomeFilter,
  RADIUS_CHOICES,
  saveHomeFilter,
  toggleValue,
  type DietCode,
  type HomeFilter,
  type PlanCode,
} from '@/flow2/data/homeFilters';
import { optionText } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useLoginGate } from '@/hooks/use-login-gate';
import { useApp as useSession } from '@/state/store';

export function HomeFilterSheet({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: (filter: HomeFilter) => void;
}) {
  const { t, lang } = useApp();
  const { session } = useSession();
  const { requireLogin, gate } = useLoginGate();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const optionsQuery = useGetAppOptionsQuery(lang, { skip: !API_ENABLED || !visible });
  const options = useMemo(
    () => (API_ENABLED && optionsQuery.data ? homeFilterOptionsFromApi(optionsQuery.data) : emptyHomeFilterOptions()),
    [optionsQuery.data],
  );
  const [draft, setDraft] = useState<HomeFilter>(emptyHomeFilter);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [openCuisine, setOpenCuisine] = useState(true);
  const [openDrinks, setOpenDrinks] = useState(true);
  const [openServices, setOpenServices] = useState(true);
  const [cuisinePopup, setCuisinePopup] = useState(false);
  const signedIn = session.signedIn && session.mode === 'customer';
  const region = options.cuisineRegions.find((item) => item.value === draft.cuisineRegion);
  const cuisineChoice = region?.cuisines.find((item) => item.value === draft.cuisine);
  const sheetHeight = Math.round(height * 0.8);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void loadHomeFilter().then((filter) => {
      if (!alive) return;
      setDraft(filter);
      setError('');
    });
    return () => {
      alive = false;
    };
  }, [visible]);

  const patch = (next: Partial<HomeFilter>) => setDraft((current) => ({ ...current, ...next }));

  const locateCity = async () => {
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
      const city = places[0]?.city || places[0]?.subregion || places[0]?.region || '';
      const postcode = (places[0]?.postalCode || '').trim().toUpperCase();
      patch({
        city,
        postcode,
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      });
      if (!city && !postcode) setError(t(FILTER_COPY.gpsFailed));
    } catch {
      setError(t(FILTER_COPY.gpsFailed));
    } finally {
      setLocating(false);
    }
  };

  const closeSheet = () => {
    setCuisinePopup(false);
    onClose();
  };

  const save = async () => {
    const next = { ...draft };
    await saveHomeFilter(next);
    onSaved(next);
    closeSheet();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={closeSheet} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.backdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={closeSheet} style={styles.backdropPress} />
          <View style={[styles.sheet, { height: sheetHeight, paddingBottom: Math.max(insets.bottom, 10) }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title}>{t(FILTER_COPY.title)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={closeSheet} style={styles.close} hitSlop={8}>
                <Icon name="close" size={16} color={palette.ink} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {error ? <Text style={styles.error}>{error}</Text> : null}

              <Section title={t(FILTER_COPY.location)}>
                <View style={styles.cityRow}>
                  <TextInput
                    value={draft.postcode || draft.city}
                    onChangeText={(value) => {
                      if (isPostcode(value)) patch({ postcode: value.trim().toUpperCase(), city: '', lat: undefined, lng: undefined });
                      else patch({ city: value, postcode: '', lat: undefined, lng: undefined });
                    }}
                    placeholder={t(FILTER_COPY.locationHint)}
                    placeholderTextColor={palette.mutedSoft}
                    autoCapitalize="characters"
                    style={[styles.input, styles.cityInput]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void locateCity()}
                    disabled={locating}
                    style={styles.gpsBtn}>
                    <Icon name="pin" size={13} color={palette.accentDark} />
                    <Text style={styles.gpsText}>{locating ? t(FILTER_COPY.locating) : 'GPS'}</Text>
                  </Pressable>
                </View>
                <Text style={styles.sub}>{t(FILTER_COPY.distance)}</Text>
                <View style={styles.row}>
                  {RADIUS_CHOICES.map((km) => (
                    <MiniChip key={km} label={`${km} km`} selected={draft.radiusKm === km} onPress={() => patch({ radiusKm: km })} />
                  ))}
                </View>
              </Section>

              <CollapseSection
                title={t(FILTER_COPY.cuisine)}
                summary={[region ? optionText(region.label, lang) : '', cuisineChoice ? optionText(cuisineChoice.label, lang) : ''].filter(Boolean).join(' · ')}
                open={openCuisine}
                onToggle={() => setOpenCuisine((current) => !current)}>
                <Text style={styles.sub}>{t(FILTER_COPY.cuisineRegion)}</Text>
                {options.cuisineRegions.length ? (
                  <View style={styles.row}>
                    {options.cuisineRegions.map((item) => (
                      <MiniChip
                        key={item.value}
                        label={optionText(item.label, lang)}
                        selected={draft.cuisineRegion === item.value}
                        onPress={() => {
                          if (draft.cuisineRegion === item.value) {
                            patch({ cuisineRegion: '', cuisine: '' });
                            setCuisinePopup(false);
                            return;
                          }
                          patch({ cuisineRegion: item.value, cuisine: '' });
                          setCuisinePopup(item.cuisines.length > 0);
                        }}
                      />
                    ))}
                  </View>
                ) : <Text style={styles.empty}>{t(FILTER_COPY.noOptions)}</Text>}
                {draft.cuisineRegion ? (
                  <Pressable accessibilityRole="button" onPress={() => setCuisinePopup(true)} style={styles.subPick} hitSlop={6}>
                    <Text style={styles.subPickText}>
                      {cuisineChoice ? optionText(cuisineChoice.label, lang) : t(FILTER_COPY.cuisineSub)}
                    </Text>
                    <View style={styles.arrowHit}>
                      <Icon name="chevron" size={18} color={palette.accentDark} />
                    </View>
                  </Pressable>
                ) : null}
              </CollapseSection>

              <CollapseSection
                title={t(FILTER_COPY.drinks)}
                summary={draft.drinks.length ? String(draft.drinks.length) : ''}
                open={openDrinks}
                onToggle={() => setOpenDrinks((current) => !current)}>
                {options.drinks.length ? (
                  <View style={styles.row}>
                    {options.drinks.map((item) => (
                      <MiniChip
                        key={item.value}
                        label={optionText(item.label, lang)}
                        selected={draft.drinks.includes(item.value)}
                        onPress={() => patch({ drinks: toggleValue(draft.drinks, item.value) })}
                      />
                    ))}
                  </View>
                ) : <Text style={styles.empty}>{t(FILTER_COPY.noOptions)}</Text>}
              </CollapseSection>
              <CollapseSection
                title={t(FILTER_COPY.services)}
                summary={draft.services.length ? String(draft.services.length) : ''}
                open={openServices}
                onToggle={() => setOpenServices((current) => !current)}>
                {options.services.length ? (
                  <View style={styles.row}>
                    {options.services.map((item) => (
                      <MiniChip
                        key={item.value}
                        label={optionText(item.label, lang)}
                        selected={draft.services.includes(item.value)}
                        onPress={() => patch({ services: toggleValue(draft.services, item.value) })}
                      />
                    ))}
                  </View>
                ) : <Text style={styles.empty}>{t(FILTER_COPY.noOptions)}</Text>}
              </CollapseSection>
              <ChipSection
                title={t(FILTER_COPY.rental)}
                empty={t(FILTER_COPY.noOptions)}
                options={options.rentals.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                selected={draft.rentals}
                onToggle={(value) => patch({ rentals: toggleValue(draft.rentals, value) })}
              />
              <ChipSection
                title={t(FILTER_COPY.diet)}
                empty={t(FILTER_COPY.noOptions)}
                options={options.diets.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                selected={draft.diets}
                onToggle={(value) => patch({ diets: toggleValue(draft.diets, value) as DietCode[] })}
              />

              <Section title={t(FILTER_COPY.maxPrice)}>
                <TextInput
                  value={draft.maxPricePerPerson}
                  onChangeText={(value) => patch({ maxPricePerPerson: value.replace(/[^\d.]/g, '') })}
                  placeholder="€ 0"
                  placeholderTextColor={palette.mutedSoft}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  style={styles.input}
                />
              </Section>

              <ChipSection
                title={t(FILTER_COPY.members)}
                empty={t(FILTER_COPY.noOptions)}
                options={options.plans.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                selected={draft.plans}
                onToggle={(value) => patch({ plans: toggleValue(draft.plans, value) as PlanCode[] })}
              />

              <Section title={t(FILTER_COPY.favorites)}>
                {signedIn ? (
                  <View style={styles.row}>
                    <MiniChip
                      label={t(FILTER_COPY.favorites)}
                      selected={draft.favoritesOnly}
                      onPress={() => patch({ favoritesOnly: !draft.favoritesOnly })}
                    />
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => requireLogin('/customer')}>
                    <Text style={styles.loginHint}>{t(FILTER_COPY.favoritesLogin)}</Text>
                  </Pressable>
                )}
              </Section>

              <Section title={t(FILTER_COPY.rating)}>
                {signedIn ? (
                  <View style={styles.stars}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityLabel={`${value}`}
                        accessibilityState={{ selected: draft.minRating === value }}
                        onPress={() => patch({ minRating: draft.minRating === value ? 0 : value })}
                        hitSlop={4}>
                        <Icon name="star" color={draft.minRating >= value ? palette.gold : palette.lineStrong} size={22} filled={draft.minRating >= value} />
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => requireLogin('/customer')}>
                    <Text style={styles.loginHint}>{t(FILTER_COPY.ratingLogin)}</Text>
                  </Pressable>
                )}
              </Section>
            </ScrollView>

            <View style={styles.footer}>
              <Pressable accessibilityRole="button" onPress={() => { setDraft(emptyHomeFilter()); setCuisinePopup(false); }} style={styles.clearBtn}>
                <Text style={styles.clearText}>{t(FILTER_COPY.clear)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => void save()} style={styles.saveBtn}>
                <Text style={styles.saveText}>{t(FILTER_COPY.save)}</Text>
              </Pressable>
            </View>
            {cuisinePopup && region ? (
              <View style={styles.popupLayer}>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setCuisinePopup(false)} style={styles.popupBackdrop} />
                <View style={styles.popupCard}>
                  <Text style={styles.popupTitle}>{optionText(region.label, lang)}</Text>
                  <Text style={styles.sub}>{t(FILTER_COPY.cuisineSub)}</Text>
                  <View style={styles.row}>
                    <MiniChip
                      label={t(FILTER_COPY.cuisineAny)}
                      selected={!draft.cuisine}
                      onPress={() => patch({ cuisine: '' })}
                    />
                    {region.cuisines.map((item) => (
                      <MiniChip
                        key={item.value}
                        label={optionText(item.label, lang)}
                        selected={draft.cuisine === item.value}
                        onPress={() => patch({ cuisine: draft.cuisine === item.value ? '' : item.value })}
                      />
                    ))}
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => setCuisinePopup(false)} style={styles.popupDone}>
                    <Text style={styles.saveText}>{t(FILTER_COPY.cuisineDone)}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
      {gate}
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function CollapseSection({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        hitSlop={8}
        style={({ pressed }) => [styles.collapseHead, pressed && styles.collapseHeadPressed]}>
        <View style={styles.collapseCopy}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {summary ? <Text style={styles.collapseSummary} numberOfLines={1}>{summary}</Text> : null}
        </View>
        <View style={[styles.arrowHit, { transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>
          <Icon name="chevron" size={18} color={palette.ink} />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

function ChipSection({
  title,
  empty,
  options,
  selected,
  onToggle,
}: {
  title: string;
  empty: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <Section title={title}>
      {options.length ? (
        <View style={styles.row}>
          {options.map((item) => (
            <MiniChip key={item.value} label={item.label} selected={selected.includes(item.value)} onPress={() => onToggle(item.value)} />
          ))}
        </View>
      ) : <Text style={styles.empty}>{empty}</Text>}
    </Section>
  );
}

function MiniChip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: palette.overlay },
  backdropPress: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.lineStrong,
    marginTop: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  title: { color: palette.ink, fontSize: 18, fontWeight: '800' },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.well,
  },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 10 },
  section: {
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
  },
  sectionTitle: { color: palette.ink, fontSize: 14, fontWeight: '700' },
  collapseHead: {
    minHeight: 44,
    paddingVertical: 6,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: radius.md,
  },
  collapseHeadPressed: { backgroundColor: palette.well },
  collapseCopy: { flex: 1, gap: 2 },
  collapseSummary: { color: palette.accentDark, fontSize: 12, fontWeight: '600' },
  arrowHit: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subPick: {
    minHeight: 44,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.accentMid,
    backgroundColor: palette.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subPickText: { color: palette.accentDark, fontSize: 12, fontWeight: '700' },
  popupLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center', paddingHorizontal: 16 },
  popupBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: palette.overlay },
  popupCard: { gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  popupTitle: { color: palette.ink, fontSize: 15, fontWeight: '700' },
  popupDone: { minHeight: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent, paddingHorizontal: 16 },
  sub: { color: palette.muted, fontSize: 12, fontWeight: '600' },
  empty: { color: palette.muted, fontSize: 12, fontWeight: '500' },
  error: { color: palette.danger, fontSize: 12, fontWeight: '600' },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    color: palette.ink,
    fontSize: 16,
    backgroundColor: palette.surfaceRaised,
  },
  cityInput: { flex: 1 },
  gpsBtn: {
    height: 48,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.accentMid,
    backgroundColor: palette.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gpsText: { color: palette.accentDark, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceRaised,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  chipText: { color: palette.inkSecondary, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: palette.accentDark, fontWeight: '700' },
  stars: { flexDirection: 'row', gap: 6 },
  loginHint: { color: palette.info, fontSize: 12, fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  clearBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: palette.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
    paddingHorizontal: 16,
  },
  saveBtn: {
    flex: 1.3,
    minHeight: 52,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent,
    paddingHorizontal: 16,
  },
  clearText: { color: palette.ink, fontSize: 15, fontWeight: '700' },
  saveText: { color: palette.white, fontSize: 15, fontWeight: '700' },
});
