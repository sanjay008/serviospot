import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { findAddressPredictions, getPlaceAddress, isGooglePlacesConfigured, parseAddressFallback, parseAddressText, type AddressPrediction, type PlaceAddress } from '@/flow2/data/googlePlaces';
import { Icon } from '@/flow2/components/Icon';
import { control, palette, radius, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export function AddressAutocomplete({
  label, value, onChangeText, onSelect, language, error, placeholder, optionalLabel, onFocusChange,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onSelect: (address: PlaceAddress) => void;
  language: string;
  error?: string;
  placeholder?: string;
  optionalLabel?: string;
  onFocusChange?: (focused: boolean) => void;
}) {
  const ui = useUiText();
  const type = useType();
  const [focused, setFocused] = useState(false);
  const [predictions, setPredictions] = useState<AddressPrediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const enabled = isGooglePlacesConfigured();

  useEffect(() => {
    if (!focused || !enabled || value.trim().length < 3) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      setLoading(true);
      void findAddressPredictions(value, language, controller.signal)
        .then((items) => {
          setPredictions(items);
          setSearchMessage(items.length ? '' : ui('No address suggestions found.'));
        })
        .catch((reason: unknown) => {
          if (!(reason instanceof Error && reason.name === 'AbortError')) {
            setPredictions([]);
            setSearchMessage(ui('Address suggestions are unavailable. Check the Google Places API key and access.'));
          }
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 300);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [enabled, focused, language, ui, value]);

  const choose = async (item: AddressPrediction) => {
    setSelecting(true);
    const fallback = parseAddressFallback(item.description);
    try {
      const address = await getPlaceAddress(item.placeId, language);
      const parsedMainText = parseAddressText(item.mainText ?? '');
      const parsedDescription = parseAddressText(item.description);
      const isPlusCode = (value: string) => /^[A-Z0-9]{4,}\+[A-Z0-9]{2,}$/i.test(value.trim());
      const placeName = [item.mainText, parsedDescription.street].find((candidate) => candidate?.trim() && !isPlusCode(candidate)) ?? '';
      const selectedAddress = {
        ...address,
        street: [address.street, parsedMainText.street, placeName].find((candidate) => candidate?.trim() && !isPlusCode(candidate)) ?? '',
        houseNumber: address.houseNumber || parsedMainText.houseNumber || parsedDescription.houseNumber,
        postcode: address.postcode || fallback.postcode,
        city: address.city || fallback.city,
      };
      if (selectedAddress.street || selectedAddress.houseNumber || selectedAddress.postcode || selectedAddress.city) onSelect(selectedAddress);
      else onChangeText(item.description);
      setPredictions([]);
      setFocused(false);
      onFocusChange?.(false);
    } catch {
      if (fallback.street || fallback.houseNumber || fallback.postcode || fallback.city) onSelect(fallback);
      else onChangeText(item.description);
      setPredictions([]);
      setFocused(false);
      onFocusChange?.(false);
    } finally {
      setSelecting(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}{optionalLabel ? <Text style={styles.optional}> · {optionalLabel}</Text> : null}</Text>
      <View>
        <TextInput
          value={value}
          onChangeText={(nextValue) => {
            onChangeText(nextValue);
            setPredictions([]);
            setSearchMessage('');
            setLoading(false);
          }}
          placeholder={placeholder}
          placeholderTextColor={palette.mutedSoft}
          autoCapitalize="words"
          autoCorrect={false}
          editable={!selecting}
          onFocus={() => { setFocused(true); onFocusChange?.(true); }}
          onBlur={() => setTimeout(() => { setFocused(false); setPredictions([]); setLoading(false); onFocusChange?.(false); }, 180)}
          style={[styles.input, market.field, styles.iconPadding, { fontSize: type.input }, focused && styles.focused, error ? styles.bad : null]}
        />
        <View pointerEvents="none" style={styles.accessory}>
          {selecting || (focused && loading) ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Icon name="pin" size={20} color={palette.accent} />
          )}
        </View>
      </View>
      {error ? <Text style={[styles.error, { fontSize: type.helper }]}>{error}</Text> : null}
      {focused && predictions.length > 0 ? (
        <View style={[market.panel, styles.results]}>
          {predictions.map((item) => (
            <Pressable key={item.placeId} accessibilityRole="button" onPress={() => void choose(item)} style={styles.result}>
              <Text style={[styles.resultText, { fontSize: type.secondary }]}>{item.description}</Text>
            </Pressable>
          ))}
          <Text style={styles.googleAttribution}>{ui('Powered by Google')}</Text>
        </View>
      ) : null}
      {focused && !enabled && value.trim().length >= 3 ? <Text style={styles.searchMessage}>{ui('Address suggestions are not configured.')}</Text> : null}
      {focused && searchMessage ? <Text style={styles.searchMessage}>{searchMessage}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, zIndex: 20, elevation: 20 },
  label: { fontWeight: '600', color: palette.inkSecondary },
  optional: { color: palette.muted, fontWeight: '500' },
  input: {
    minHeight: control.height, borderRadius: radius.md, borderWidth: 1.5, borderColor: palette.line,
    backgroundColor: palette.surface, paddingHorizontal: spacing.lg, color: palette.ink,
  },
  focused: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  bad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  error: { color: palette.danger, fontWeight: '600' },
  iconPadding: { paddingRight: 48 },
  accessory: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  results: { borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, overflow: 'hidden' },
  result: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  resultText: { color: palette.ink },
  googleAttribution: { color: palette.muted, fontSize: 11, textAlign: 'right', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  searchMessage: { color: palette.muted, fontSize: 12, paddingHorizontal: spacing.xs },
});
