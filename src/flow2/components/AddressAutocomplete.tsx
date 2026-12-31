import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { findAddressPredictions, getPlaceAddress, isGooglePlacesConfigured, parseAddressFallback, parseAddressText, type AddressPrediction, type PlaceAddress } from '@/flow2/data/googlePlaces';
import { Icon } from '@/flow2/components/Icon';
import { control, palette, radius, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export function AddressAutocomplete({
  label, value, onChangeText, onSelect, language, error, placeholder, optionalLabel, required = false, onFocusChange, onSelectingChange, fullAddress = false, onLocate, locating = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  fullAddress?: boolean;
  onSelectingChange?: (pending: boolean) => void;
  onSelect: (address: PlaceAddress, description: string) => void;
  language: string;
  error?: string;
  placeholder?: string;
  optionalLabel?: string;
  required?: boolean;
  onFocusChange?: (focused: boolean) => void;
  onLocate?: () => void;
  locating?: boolean;
}) {
  const ui = useUiText();
  const type = useType();
  const input = useRef<TextInput>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(blurTimer.current), []);
  const [selectionError, setSelectionError] = useState(false);
  const [focused, setFocused] = useState(false);
  const [predictions, setPredictions] = useState<AddressPrediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const enabled = isGooglePlacesConfigured();

  const locate = () => {
    input.current?.blur();
    setFocused(false);
    setPredictions([]);
    setSearchMessage('');
    Keyboard.dismiss();
    onLocate?.();
  };

  useEffect(() => {
    if (!focused || selecting || !enabled || value.trim().length < (fullAddress ? 1 : 3)) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      setLoading(true);
      void findAddressPredictions(value, language, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) return;
          setPredictions(items);
          setSearchMessage(items.length ? '' : ui('No address suggestions found.'));
        })
        .catch((reason: unknown) => {
          if (!controller.signal.aborted && !(reason instanceof Error && reason.name === 'AbortError')) {
            setPredictions([]);
            setSearchMessage(ui('Address suggestions are unavailable. Check the Google Places API key and access.'));
          }
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, fullAddress ? 0 : 300);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [enabled, focused, fullAddress, language, selecting, ui, value]);

  const choose = async (item: AddressPrediction) => {
    input.current?.blur();
    setFocused(false);
    setPredictions([]);
    setSearchMessage('');
    setLoading(false);
    setSelectionError(false);
    setSelecting(true);
    onSelectingChange?.(true);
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
      if (fullAddress && !address.coordinates) {
        setSelectionError(true);
      } else {
        onSelect(selectedAddress, item.description);
      }
    } catch {
      if (fullAddress) setSelectionError(true);
      else onSelect(fallback, item.description);
    } finally {
      onSelectingChange?.(false);
      setSelecting(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}{required ? <Text style={styles.required}> *</Text> : null}{optionalLabel ? <Text style={styles.optional}> · {optionalLabel}</Text> : null}</Text>
      <View style={styles.fieldRow}>
        <View style={styles.fieldGrow}>
          <TextInput
            ref={input}
            multiline={fullAddress}
            submitBehavior="blurAndSubmit"
            value={value}
            onChangeText={(nextValue) => {
              setSelectionError(false);
              onChangeText(nextValue);
              setPredictions([]);
              setSearchMessage('');
              setLoading(false);
            }}
            placeholder={placeholder}
            placeholderTextColor={palette.mutedSoft}
            autoCapitalize="words"
            autoCorrect={false}
            editable={!selecting && !locating}
            onFocus={() => { clearTimeout(blurTimer.current); setFocused(true); onFocusChange?.(true); }}
            onBlur={() => { blurTimer.current = setTimeout(() => { setFocused(false); setPredictions([]); setLoading(false); onFocusChange?.(false); }, 180); }}
            style={[styles.input, market.field, styles.iconPadding, { fontSize: type.input }, focused && styles.focused, error ? styles.bad : null]}
          />
          {onLocate ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ui('Use current location')}
              disabled={locating || selecting}
              onPress={locate}
              hitSlop={8}
              style={styles.accessory}>
              {locating || selecting || (focused && loading) ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <Icon name="pin" size={20} color={palette.accent} />
              )}
            </Pressable>
          ) : (
            <View pointerEvents="none" style={styles.accessory}>
              {selecting || (focused && loading) ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <Icon name="pin" size={20} color={palette.accent} />
              )}
            </View>
          )}
        </View>
        {onLocate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ui('Use current location')}
            disabled={locating || selecting}
            onPress={locate}
            style={styles.gpsBtn}>
            {locating ? (
              <ActivityIndicator size="small" color={palette.accentDark} />
            ) : (
              <>
                <Icon name="pin" size={13} color={palette.accentDark} />
                <Text style={styles.gpsText}>GPS</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={[styles.error, { fontSize: type.helper }]}>{error}</Text> : null}
      {selectionError ? <Text style={styles.error}>{ui('Could not load this location. Please select the address again.')}</Text> : null}
      {focused && (predictions.length > 0 || (fullAddress && loading)) ? (
        <View style={[market.panel, styles.results]}>
          {loading && !predictions.length ? <ActivityIndicator style={styles.result} color={palette.accent} /> : null}
          {predictions.map((item) => (
            <Pressable key={item.placeId} accessibilityRole="button" onPress={() => void choose(item)} style={styles.result}>
              <Text style={[styles.resultText, { fontSize: type.secondary }]}>{item.description}</Text>
            </Pressable>
          ))}
          <Text style={styles.googleAttribution}>{ui('Powered by Google')}</Text>
        </View>
      ) : null}
      {focused && !enabled && value.trim().length >= (fullAddress ? 1 : 3) ? <Text style={styles.searchMessage}>{ui('Address suggestions are not configured.')}</Text> : null}
      {focused && searchMessage ? <Text style={styles.searchMessage}>{searchMessage}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, zIndex: 20, elevation: 20 },
  label: { fontWeight: '600', color: palette.inkSecondary },
  required: { color: palette.danger, fontWeight: '800' },
  optional: { color: palette.muted, fontWeight: '500' },
  input: {
    minHeight: control.height, borderRadius: radius.md, borderWidth: 1.5, borderColor: palette.line,
    backgroundColor: palette.surface, paddingHorizontal: spacing.lg, color: palette.ink,
  },
  focused: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  bad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  error: { color: palette.danger, fontWeight: '600' },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldGrow: { flex: 1 },
  gpsBtn: {
    minHeight: control.height,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: palette.accentMid,
    backgroundColor: palette.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  gpsText: { color: palette.accentDark, fontSize: 12, fontWeight: '700' },
  iconPadding: { paddingRight: 48 },
  accessory: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  results: { borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, overflow: 'hidden' },
  result: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  resultText: { color: palette.ink },
  googleAttribution: { color: palette.muted, fontSize: 11, textAlign: 'right', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  searchMessage: { color: palette.muted, fontSize: 12, paddingHorizontal: spacing.xs },
});
