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
import { palette } from '@/flow2/constants/theme';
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
  const signedIn = session.signedIn && session.mode === 'customer';
  const region = options.cuisineRegions.find((item) => item.value === draft.cuisineRegion);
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

  const save = async () => {
    const next = { ...draft };
    await saveHomeFilter(next);
    onSaved(next);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.backdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.backdropPress} />
          <View style={[styles.sheet, { height: sheetHeight, paddingBottom: Math.max(insets.bottom, 10) }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title}>{t(FILTER_COPY.title)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close} hitSlop={8}>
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

              <Section title={t(FILTER_COPY.cuisine)}>
                <Text style={styles.sub}>{t(FILTER_COPY.cuisineRegion)}</Text>
                {options.cuisineRegions.length ? (
                  <View style={styles.row}>
                    {options.cuisineRegions.map((item) => (
                      <MiniChip
                        key={item.value}
                        label={optionText(item.label, lang)}
                        selected={draft.cuisineRegion === item.value}
                        onPress={() => patch({ cuisineRegion: draft.cuisineRegion === item.value ? '' : item.value, cuisine: '' })}
                      />
                    ))}
                  </View>
                ) : <Text style={styles.empty}>{t(FILTER_COPY.noOptions)}</Text>}
                {draft.cuisineRegion ? (
                  <>
                    <Text style={styles.sub}>{t(FILTER_COPY.cuisineSub)}</Text>
                    {region?.cuisines.length ? (
                      <View style={styles.row}>
                        {region.cuisines.map((item) => (
                          <MiniChip
                            key={item.value}
                            label={optionText(item.label, lang)}
                            selected={draft.cuisine === item.value}
                            onPress={() => patch({ cuisine: draft.cuisine === item.value ? '' : item.value })}
                          />
                        ))}
                      </View>
                    ) : <Text style={styles.empty}>{t(FILTER_COPY.noOptions)}</Text>}
                  </>
                ) : null}
              </Section>

              <ChipSection
                title={t(FILTER_COPY.drinks)}
                empty={t(FILTER_COPY.noOptions)}
                options={options.drinks.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                selected={draft.drinks}
                onToggle={(value) => patch({ drinks: toggleValue(draft.drinks, value) })}
              />
              <ChipSection
                title={t(FILTER_COPY.services)}
                empty={t(FILTER_COPY.noOptions)}
                options={options.services.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                selected={draft.services}
                onToggle={(value) => patch({ services: toggleValue(draft.services, value) })}
              />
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
              <Pressable accessibilityRole="button" onPress={() => setDraft(emptyHomeFilter())} style={styles.clearBtn}>
                <Text style={styles.clearText}>{t(FILTER_COPY.clear)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => void save()} style={styles.saveBtn}>
                <Text style={styles.saveText}>{t(FILTER_COPY.save)}</Text>
              </Pressable>
            </View>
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
  title: { color: palette.ink, fontSize: 16, fontWeight: '700' },
  close: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.well,
  },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 14 },
  section: { gap: 8 },
  sectionTitle: { color: palette.ink, fontSize: 13, fontWeight: '700' },
  sub: { color: palette.muted, fontSize: 11, fontWeight: '600' },
  empty: { color: palette.muted, fontSize: 11, fontWeight: '500' },
  error: { color: palette.danger, fontSize: 12, fontWeight: '600' },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    height: 40,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: palette.ink,
    fontSize: 13,
    backgroundColor: palette.surfaceRaised,
  },
  cityInput: { flex: 1 },
  gpsBtn: {
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 10,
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
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 15,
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
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
  },
  saveBtn: {
    flex: 1.3,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent,
  },
  clearText: { color: palette.ink, fontSize: 13, fontWeight: '700' },
  saveText: { color: palette.white, fontSize: 13, fontWeight: '700' },
});
