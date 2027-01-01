import { Icon } from '@/flow2/components/Icon';
import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

function parseTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  const date = new Date();
  date.setSeconds(0, 0);
  if (match) date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  else date.setHours(12, 0, 0, 0);
  return date;
}

function formatTime(value: Date) {
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

export function TimeField({
  label,
  value,
  onChange,
  placeholder = 'HH:mm',
  hint,
  error,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
}) {
  const ui = useUiText();
  const type = useType();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [pendingTime, setPendingTime] = useState(() => parseTime(value));

  const openPicker = () => {
    setPendingTime(parseTime(value));
    setOpen(true);
  };
  const cancel = () => setOpen(false);
  const confirm = () => {
    onChange(formatTime(pendingTime));
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}{required ? <Text style={styles.required}> *</Text> : null}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ui('Choose time for {label}', { label })}
        accessibilityHint={ui('Opens a time picker')}
        onPress={openPicker}
        style={({ pressed }) => [styles.field, error ? styles.bad : null, pressed && styles.pressed]}>
        <Text style={[styles.value, { fontSize: type.input }, !value && styles.placeholder]}>{value || placeholder}</Text>
        <Icon name="clock" color={palette.accentDark} size={19} />
      </Pressable>
      {error ? (
        <Text style={[styles.error, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{ui(error)}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{ui(hint)}</Text>
      ) : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={cancel} statusBarTranslucent>
        <View style={styles.modalRoot}>
          {Platform.OS === 'android' ? (
            <DateTimePicker
              value={pendingTime}
              mode="time"
              display="default"
              presentation="dialog"
              is24Hour
              accentColor={palette.accent}
              positiveButton={{ label: ui('Done') }}
              negativeButton={{ label: ui('Cancel') }}
              onValueChange={(_event, time) => {
                onChange(formatTime(time));
                setOpen(false);
              }}
              onDismiss={cancel}
              style={styles.hiddenHost}
            />
          ) : (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={ui('Cancel')} style={styles.backdrop} onPress={cancel} />
              <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
                <View style={market.grip} />
                <View style={styles.sheetHeader}>
                  <Pressable accessibilityRole="button" onPress={cancel} hitSlop={8}>
                    <Text style={[styles.cancelText, { fontSize: type.body }]}>{ui('Cancel')}</Text>
                  </Pressable>
                  <Text style={[styles.sheetTitle, { fontSize: type.body }]}>{label}</Text>
                  <Pressable accessibilityRole="button" onPress={confirm} hitSlop={8}>
                    <Text style={[styles.doneText, { fontSize: type.body }]}>{ui('Done')}</Text>
                  </Pressable>
                </View>
                <DateTimePicker
                  value={pendingTime}
                  mode="time"
                  display="spinner"
                  is24Hour
                  accentColor={palette.accent}
                  themeVariant="light"
                  onValueChange={(_event, time) => setPendingTime(time)}
                />
              </View>
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { fontWeight: '700', color: palette.ink },
  required: { color: palette.danger, fontWeight: '800' },
  field: {
    ...market.field,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  pressed: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  bad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  value: { flex: 1, color: palette.ink, includeFontPadding: false },
  placeholder: { color: palette.mutedSoft },
  error: { color: palette.danger, fontWeight: '600' },
  hint: { color: palette.muted },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(19, 31, 29, 0.38)' },
  sheet: {
    ...market.sheet,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  sheetHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: palette.ink, fontWeight: '700' },
  cancelText: { color: palette.muted, fontWeight: '600' },
  doneText: { color: palette.accentDark, fontWeight: '700' },
  hiddenHost: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
