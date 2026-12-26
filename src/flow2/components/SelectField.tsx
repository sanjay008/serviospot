import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius, shadow, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export type SelectOption = { value: string; label: string };

type Anchor = { x: number; y: number; width: number; height: number };

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  hint,
  error,
  required = false,
}: {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
}) {
  const ui = useUiText();
  const type = useType();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const anchorRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [query, setQuery] = useState('');
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  const selected = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  const close = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setOpen(false);
    setQuery('');
  };
  const choose = (next: string) => {
    onChange(next);
    Keyboard.dismiss();
    setQuery('');
    // Keep the modal owning the tap while the selected value updates the form.
    // This prevents the same touch from activating a newly mounted field beneath it.
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setOpen(false);
    }, 180);
  };
  const openMenu = () => {
    setQuery('');
    anchorRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setOpen(true);
    });
  };

  const spaceBelow = anchor ? windowHeight - (anchor.y + anchor.height) - insets.bottom : 0;
  const spaceAbove = anchor ? anchor.y - insets.top : 0;
  const openUp = Boolean(anchor && spaceBelow < 180 && spaceAbove > spaceBelow);
  const menuMaxHeight = Math.max(120, Math.min(280, (openUp ? spaceAbove : spaceBelow) - 12));
  const menuTop = anchor && !openUp ? anchor.y + anchor.height + 4 : undefined;
  const menuBottom = anchor && openUp ? windowHeight - anchor.y + 4 : undefined;
  const searchable = options.length > 8;
  const visibleOptions = searchable && query.trim()
    ? options.filter((option) => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    : options;

  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}{required ? <Text style={styles.required}> *</Text> : null}</Text> : null}

      <View ref={anchorRef} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={label ?? ui('Open dropdown')}
          onPress={openMenu}
          style={({ pressed }) => [styles.trigger, pressed && styles.triggerPressed, error ? styles.bad : null, open && styles.triggerOpen]}>
          <Text
            style={[styles.value, { fontSize: type.input }, !selected && styles.placeholder]}
            numberOfLines={1}>
            {selected?.label ?? placeholder ?? ui('Select…')}
          </Text>
          <View style={[styles.chevronWrap, open && styles.chevronOpen]}>
            <Icon name="chevron" color={palette.accentDark} size={16} />
          </View>
        </Pressable>
      </View>

      {error ? (
        <Text style={[styles.error, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{hint}</Text>
      ) : null}

      <Modal visible={open && anchor != null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={close} />
          {anchor ? (
            <View style={[styles.menu, { top: menuTop, bottom: menuBottom, left: anchor.x, width: anchor.width, maxHeight: menuMaxHeight }]}>
              {searchable ? (
                <View style={styles.searchRow}>
                  <Icon name="search" color={palette.muted} size={16} />
                  <TextInput
                    accessibilityLabel={ui('Search options')}
                    value={query}
                    onChangeText={setQuery}
                    placeholder={ui('Search…')}
                    placeholderTextColor={palette.muted}
                    returnKeyType="search"
                    autoCorrect={false}
                    style={[styles.searchInput, { fontSize: type.secondary }]}
                  />
                </View>
              ) : null}
              <ScrollView keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false}>
                {visibleOptions.length ? visibleOptions.map((option, index) => {
                  const active = option.value === value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={(event) => {
                        event.stopPropagation();
                        choose(option.value);
                      }}
                      style={({ pressed }) => [styles.option, index > 0 && styles.partition, active && styles.optionActive, pressed && styles.optionPressed]}>
                      <Text
                        style={[
                          styles.optionText,
                          { fontSize: type.secondary, lineHeight: leading(type.secondary, 4) },
                          active && styles.optionTextActive,
                        ]}>
                        {option.label}
                      </Text>
                      {active ? <Icon name="check" color={palette.accentDark} size={16} /> : null}
                    </Pressable>
                  );
                }) : <Text style={[styles.noResults, { fontSize: type.small }]}>{ui('No matching options')}</Text>}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { fontWeight: '700', color: palette.ink },
  trigger: {
    ...market.field,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  triggerPressed: {
    borderColor: palette.accentMid,
    backgroundColor: palette.accentSoft,
  },
  triggerOpen: {
    borderColor: palette.accent,
  },
  value: {
    flex: 1,
    color: palette.ink,
    fontWeight: '500',
    paddingVertical: 12,
  },
  placeholder: {
    color: palette.mutedSoft,
    fontWeight: '500',
  },
  chevronWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.well,
    borderWidth: 1,
    borderColor: palette.line,
    transform: [{ rotate: '90deg' }],
  },
  chevronOpen: {
    transform: [{ rotate: '-90deg' }],
  },
  required: { color: palette.danger, fontWeight: '800' },
  bad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  error: { color: palette.danger, fontWeight: '600' },
  hint: { color: palette.muted },
  modalRoot: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(8,35,31,0.15)', position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  menu: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    overflow: 'hidden',
    ...shadow,
  },
  searchRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  searchInput: { flex: 1, minWidth: 0, color: palette.ink, paddingVertical: spacing.sm },
  noResults: { color: palette.muted, textAlign: 'center', padding: spacing.lg },
  option: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  partition: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.lineStrong,
  },
  optionActive: {
    borderStartWidth: 4, borderStartColor: palette.accent,
    backgroundColor: palette.accentSoft,
  },
  optionPressed: {
    backgroundColor: palette.well,
  },
  optionText: {
    flex: 1,
    color: palette.ink,
    fontWeight: '500',
  },
  optionTextActive: {
    color: palette.accentDark,
    fontWeight: '700',
  },
});
