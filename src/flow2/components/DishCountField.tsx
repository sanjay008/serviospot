import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

export function DishCountField({
  label,
  value,
  max,
  disabled = false,
  maxLabel,
  onChange,
  onLabelPress,
}: {
  label: string;
  value: number;
  max: number;
  disabled?: boolean;
  maxLabel?: string;
  onChange: (value: number) => void;
  onLabelPress?: (anchor: View) => void;
}) {
  const rowRef = useRef<View>(null);
  const type = useType();
  const [text, setText] = useState<string | null>(null);
  const display = disabled ? '0' : (text ?? String(value));

  const commit = (raw: string) => {
    if (disabled) {
      setText(null);
      return;
    }
    const digits = raw.replace(/\D/g, '');
    const next = digits ? Math.max(0, Math.min(max, Number(digits))) : 0;
    onChange(next);
    setText(null);
  };

  return (
    <View ref={rowRef} collapsable={false} style={styles.row}>
      <View style={styles.labelCol}>
        {onLabelPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => { if (rowRef.current) onLabelPress(rowRef.current); }}
            style={styles.labelPress}>
            <Text style={[styles.label, { fontSize: type.secondary }]}>{label}</Text>
            <Icon name="info" color={palette.accent} size={14} />
          </Pressable>
        ) : (
          <Text style={[styles.label, { fontSize: type.secondary }]}>{label}</Text>
        )}
        {maxLabel ? <Text style={[styles.maxLabel, { fontSize: type.caption }]}>{maxLabel}</Text> : null}
      </View>
      <TextInput
        accessibilityLabel={label}
        editable={!disabled}
        value={display}
        onChangeText={(next) => {
          if (disabled) return;
          setText(next.replace(/\D/g, '').slice(0, Math.max(1, String(max).length)));
        }}
        onBlur={() => commit(text ?? String(value))}
        onSubmitEditing={() => commit(text ?? String(value))}
        keyboardType="number-pad"
        inputMode="numeric"
        selectTextOnFocus
        maxLength={Math.max(1, String(Math.max(max, 0)).length)}
        style={[styles.input, disabled && styles.inputDisabled, { fontSize: type.body }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  labelCol: { flex: 7, minWidth: 0, gap: 2 },
  labelPress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: palette.ink, fontWeight: '600', flexShrink: 1 },
  maxLabel: { color: palette.accentDark, fontWeight: '700' },
  input: {
    flex: 3,
    minWidth: 64,
    maxWidth: 96,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: palette.lineStrong,
    backgroundColor: palette.surface,
    color: palette.ink,
    fontWeight: '700',
    textAlign: 'center',
  },
  inputDisabled: { backgroundColor: palette.well, color: palette.muted },
});
