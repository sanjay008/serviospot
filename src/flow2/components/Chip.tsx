import { Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, radius, spacing } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

type LabelOf<T extends string> = (option: T) => string;
const same = <T extends string>(option: T): string => option;

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const type = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.on, pressed && !selected && styles.pressed]}>
      <Text style={[styles.text, selected && styles.onText, { fontSize: type.secondary }]}>{selected ? '✓  ' : ''}{label}</Text>
    </Pressable>
  );
}

export function ChipGroup<T extends string>({
  options,
  selected,
  onToggle,
  labelOf = same,
}: {
  options: T[];
  selected: T[];
  onToggle: (item: T) => void;
  labelOf?: LabelOf<T>;
}) {
  return (
    <View style={styles.row}>
      {options.map((option) => (
        <Chip key={option} label={labelOf(option)} selected={selected.includes(option)} onPress={() => onToggle(option)} />
      ))}
    </View>
  );
}

export function ChipSingle<T extends string>({
  options,
  value,
  onChange,
  labelOf = same,
}: {
  options: T[];
  value: T;
  onChange: (value: T) => void;
  labelOf?: LabelOf<T>;
}) {
  return (
    <View style={styles.row}>
      {options.map((option) => (
        <Chip key={option} label={labelOf(option)} selected={value === option} onPress={() => onChange(option)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    maxWidth: '100%',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1.5,
    borderColor: palette.line,
  },
  on: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accent,
  },
  pressed: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accentMid,
  },
  text: { color: palette.inkSecondary, fontWeight: '600', textAlign: 'center' },
  onText: { fontWeight: '700', color: palette.accentDark },
});
