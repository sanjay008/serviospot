import { market } from '@/components/MarketDesign';
import { currentLocale } from '@/localization/i18n';
import { useUiText } from '@/localization/useUiText';
import { DateTimePicker, type DateTimePickerEvent } from '@expo/ui/community/datetime-picker';
import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/flow2/components/Icon';
import { palette, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDisplay(date: Date) {
  return new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium' }).format(date);
}

export function DateField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  error,
  required = false,
  minimumDate,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  minimumDate?: Date;
}) {
  const ui = useUiText();
  const type = useType();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const minDate = useMemo(() => {
    const floor = minimumDate ? new Date(minimumDate) : startOfToday();
    floor.setHours(0, 0, 0, 0);
    return floor;
  }, [minimumDate]);

  const selected = useMemo(() => parseDate(value), [value]);
  const pickerValue = useMemo(() => {
    if (selected && selected.getTime() >= minDate.getTime()) return selected;
    return minDate;
  }, [selected, minDate]);

  const [pendingDate, setPendingDate] = useState<Date | null>(null);
  const openPicker = () => {
    setPendingDate(pickerValue);
    setOpen(true);
  };
  const closePicker = () => setOpen(false);

  const applyDate = (next?: Date) => {
    if (!next) return;
    const normalized = new Date(next);
    normalized.setHours(0, 0, 0, 0);
    if (normalized.getTime() < minDate.getTime()) return;
    onChange(formatDate(normalized));
  };

  const onAndroidChange = (event: DateTimePickerEvent, date?: Date) => {
    closePicker();
    if (event.type !== 'set') return;
    applyDate(date);
  };

  const onIosChange = (_event: DateTimePickerEvent, date?: Date) => {
    if (date) setPendingDate(date);
  };

  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}{required ? <Text style={styles.required}> *</Text> : null}</Text> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? ui('Open calendar for {label}', { label }) : ui('Open calendar')}
        onPress={openPicker}
        style={({ pressed }) => [styles.field, error ? styles.bad : null, pressed && styles.fieldPressed]}>
        <Text style={[styles.value, { fontSize: type.input }, !selected && styles.placeholder]} numberOfLines={1}>
          {selected ? formatDisplay(selected) : placeholder ?? ui('No date selected')}
        </Text>
        <Icon name="calendar" color={palette.accentDark} size={20} />
      </Pressable>

      {error ? (
        <Text style={[styles.error, { fontSize: type.caption, lineHeight: leading(type.caption, 5) }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { fontSize: type.caption, lineHeight: leading(type.caption, 5) }]}>{hint}</Text>
      ) : null}

      {/* Keep picker outside the form flow so opening it never shifts fields below. */}
      <Modal visible={open} transparent animationType="fade" onRequestClose={closePicker} statusBarTranslucent>
        <View style={styles.modalRoot} pointerEvents="box-none">
          {Platform.OS === 'android' ? (
            <DateTimePicker
              value={pickerValue}
              mode="date"
              display="default"
              presentation="dialog"
              minimumDate={minDate}
              accentColor={palette.accent}
              onChange={onAndroidChange}
              onDismiss={closePicker}
              style={styles.hiddenHost}
            />
          ) : (
            <>
              <Pressable style={styles.backdrop} onPress={closePicker} />
              <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <View style={market.grip} />
                <View style={styles.sheetHeader}>
                  <Pressable onPress={closePicker} hitSlop={8}>
                    <Text style={[styles.sheetAction, { fontSize: type.body }]}>{ui('Cancel')}</Text>
                  </Pressable>
                  <Text style={[styles.sheetTitle, { fontSize: type.body }]}>{label ?? ui('Select date')}</Text>
                  <Pressable onPress={() => { applyDate(pendingDate ?? pickerValue); closePicker(); }} hitSlop={8}>
                    <Text style={[styles.sheetActionDone, { fontSize: type.body }]}>{ui('Done')}</Text>
                  </Pressable>
                </View>
                <DateTimePicker
                  value={pendingDate ?? pickerValue}
                  mode="date"
                  display="inline"
                  minimumDate={minDate}
                  accentColor={palette.accent}
                  themeVariant="light"
                  onChange={onIosChange}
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  fieldPressed: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  value: { flex: 1, color: palette.ink, includeFontPadding: false },
  placeholder: { color: palette.mutedSoft },
  bad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  error: { color: palette.danger },
  hint: { color: palette.muted },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  hiddenHost: {
    width: 0,
    height: 0,
    opacity: 0,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: palette.overlay,
  },
  sheet: {
    ...market.sheet,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  sheetTitle: { fontWeight: '700', color: palette.ink },
  sheetAction: { color: palette.muted, fontWeight: '600' },
  sheetActionDone: { color: palette.accentDark, fontWeight: '700' },
});
