import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Flag, FlagType, getAllCountries, type CountryCode } from 'react-native-country-picker-modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, radius } from '@/constants/theme';
import { useType } from '@/hooks/use-type';

type PickerCountry = {
  cca2: CountryCode;
  callingCode: string[];
  name: string | { common: string };
};

const AVAILABLE_COUNTRIES = new Set<CountryCode>(['NL', 'IN']);

function countryNameOf(country: PickerCountry) {
  return typeof country.name === 'string' ? country.name : country.name.common;
}

export function CountryCodePicker({ value, countryName, onChange }: { value: string; countryName: string; onChange: (code: string, name: string) => void }) {
  const ui = useUiText();
  const type = useType();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [countries, setCountries] = useState<PickerCountry[]>([]);
  const [countryCode, setCountryCode] = useState<CountryCode>('NL');

  useEffect(() => {
    let active = true;
    getAllCountries(FlagType.FLAT, 'common').then((loaded) => {
      if (!active) return;
      const list = (loaded as PickerCountry[]).filter((country) => AVAILABLE_COUNTRIES.has(country.cca2));
      setCountries(list);
      const matchByName = list.find((country) => countryNameOf(country) === countryName);
      const match = matchByName ?? list.find((country) => country.callingCode.includes(value.replace(/^\+/, '')));
      if (match) setCountryCode(match.cca2);
    });
    return () => { active = false; };
  }, [countryName, value]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^\+/, '');
    const filtered = needle
      ? countries.filter((country) => {
          const name = ui(countryNameOf(country)).toLowerCase();
          const code = country.callingCode[0] ?? '';
          return name.includes(needle) || code.includes(needle) || country.cca2.toLowerCase().includes(needle);
        })
      : countries;
    return [...filtered].sort((a, b) => {
      const order: Record<string, number> = { NL: 0, IN: 1 };
      return (order[a.cca2] ?? 2) - (order[b.cca2] ?? 2);
    });
  }, [countries, query, ui]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${ui('Country code')} +${value} ${ui(countryName)}`}
        onPress={() => setOpen(true)}
        style={styles.trigger}
      >
        <Flag countryCode={countryCode} withEmoji={false} flagSize={type.screenTitle} />
        <Text style={[styles.code, { fontSize: type.body }]}>+{value || '31'}</Text>
        <Text style={[styles.chevron, { fontSize: type.body }]}>⌄</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel={ui('Close country picker')} style={styles.backdrop} onPress={close} />
          <View style={[styles.sheet, market.sheet, { height: Math.round(height * 0.7), paddingBottom: Math.max(insets.bottom, 12) }]}>
            <View style={styles.handle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={ui('Search country or code')}
              placeholderTextColor={palette.muted}
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
              style={[styles.search, { fontSize: type.input }]}
            />
            <FlatList
              data={shown}
              keyExtractor={(item) => item.cca2}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              renderItem={({ item }) => {
                const name = countryNameOf(item);
                const callingCode = item.callingCode[0] ?? '';
                const selected = item.cca2 === countryCode;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setCountryCode(item.cca2);
                      onChange(callingCode, name);
                      close();
                    }}
                    style={[styles.row, selected && styles.rowSelected]}
                  >
                    <Flag countryCode={item.cca2} withEmoji={false} flagSize={22} />
                    <Text style={[styles.name, { fontSize: type.body }]} numberOfLines={1}>{ui(name)}</Text>
                    <Text style={[styles.calling, { fontSize: type.body }]}>+{callingCode}</Text>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { height: 48, minWidth: 100, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: palette.line, borderRadius: radius.md, backgroundColor: palette.surface },
  code: { fontWeight: '700', color: palette.ink },
  chevron: { color: palette.muted, marginTop: -4 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: palette.overlay },
  sheet: { backgroundColor: palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 16, gap: 12 },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: palette.lineStrong },
  search: { height: 48, borderWidth: 1, borderColor: palette.line, borderRadius: radius.md, paddingHorizontal: 14, color: palette.ink, backgroundColor: palette.well },
  list: { flex: 1 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  rowSelected: { backgroundColor: palette.accentSoft, marginHorizontal: -16, paddingHorizontal: 16 },
  name: { flex: 1, color: palette.ink, fontWeight: '600' },
  calling: { color: palette.muted, fontWeight: '700' },
});
