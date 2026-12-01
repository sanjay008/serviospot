import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import CountryPickerModal, { Flag, FlagType, getAllCountries, type CountryCode } from 'react-native-country-picker-modal';

import { palette } from '@/constants/theme';
import { useType } from '@/hooks/use-type';

export function CountryCodePicker({ value, countryName, onChange }: { value: string; countryName: string; onChange: (code: string, name: string) => void }) {
  const type = useType();
  const [countryCode, setCountryCode] = useState<CountryCode>('NL');

  useEffect(() => {
    let active = true;
    getAllCountries(FlagType.FLAT, 'common').then((countries) => {
      const matchByName = countries.find((country) => {
        const name = typeof country.name === 'string' ? country.name : country.name.common;
        return name === countryName;
      });
      const match = matchByName ?? countries.find((country) => country.callingCode.includes(value.replace(/^\+/, '')));
      if (active && match) setCountryCode(match.cca2);
    });
    return () => { active = false; };
  }, [countryName, value]);

  return (
    <CountryPickerModal
      countryCode={countryCode}
      withFlag
      withEmoji={false}
      withCallingCode
      withFilter
      withCallingCodeButton={false}
      withCountryNameButton={false}
      withFlagButton
      preferredCountries={['NL']}
      onSelect={(country) => {
        setCountryCode(country.cca2);
        onChange(country.callingCode[0] ?? '', typeof country.name === 'string' ? country.name : country.name.common);
      }}
      renderFlagButton={({ countryCode: selectedCode, onOpen }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Country code +${value} ${countryName}`}
          onPress={onOpen}
          style={styles.trigger}
        >
          <Flag countryCode={selectedCode ?? 'NL'} withEmoji={false} flagSize={type.screenTitle} />
          <Text style={[styles.code, { fontSize: type.body }]}>+{value || '31'}</Text>
          <Text style={[styles.chevron, { fontSize: type.body }]}>⌄</Text>
        </Pressable>
      )}
      theme={{
        backgroundColor: palette.surface,
        onBackgroundTextColor: palette.ink,
        primaryColor: palette.ink,
        primaryColorVariant: palette.line,
        backdropColor: 'rgba(20, 18, 28, 0.42)',
        dialogBorderRadius: 24,
        itemHeight: 52,
        flagSize: type.screenTitle,
        flagSizeButton: type.screenTitle,
      }}
      filterProps={{
        placeholder: 'Search country or code',
        placeholderTextColor: palette.muted,
        style: { height: 46, paddingHorizontal: 14, borderWidth: 1, borderColor: palette.line, borderRadius: 12, color: palette.ink, fontSize: type.input },
      }}
      modalProps={{ animationType: 'slide', transparent: true }}
    />
  );
}

const styles = StyleSheet.create({
  trigger: { height: 48, minWidth: 100, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: palette.line, borderRadius: 12, backgroundColor: palette.surface },
  code: { fontWeight: '700', color: palette.ink },
  chevron: { color: palette.muted, marginTop: -4 },
});
