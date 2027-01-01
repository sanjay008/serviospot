import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type InputModeOptions, type KeyboardTypeOptions } from 'react-native';

import { Icon, type IconName } from '@/flow2/components/Icon';
import { control, palette, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export function Input({
  containerRef,
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  inputMode,
  maxLength,
  error,
  hint,
  required = false,
  optionalLabel,
  secure,
  autoCapitalize,
  editable = true,
  rightAction,
  rightIcon,
}: {
  containerRef?: React.Ref<View>;
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  inputMode?: InputModeOptions;
  maxLength?: number;
  error?: string;
  hint?: string;
  required?: boolean;
  optionalLabel?: string;
  secure?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  editable?: boolean;
  rightAction?: { label: string; onPress: () => void; disabled?: boolean };
  rightIcon?: IconName;
}) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const ui = useUiText();
  const type = useType();
  const showToggle = !!secure;
  return (
    <View ref={containerRef} collapsable={!containerRef} style={styles.wrap}>
      {label || rightAction || showToggle ? (
        <View style={styles.labelRow}>
          {label ? (
            <Text numberOfLines={1} style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>
              {label}
              {required ? <Text style={styles.required}> *</Text> : null}
              {optionalLabel ? <Text style={styles.optional}> · {optionalLabel}</Text> : null}
            </Text>
          ) : (
            <View />
          )}
          {showToggle ? (
            <Pressable accessibilityRole="button" onPress={() => setHidden((value) => !value)} hitSlop={control.hitSlop}>
              <Text style={[styles.actionText, { fontSize: type.caption }]}>{hidden ? ui('Show') : ui('Hide')}</Text>
            </Pressable>
          ) : rightAction ? (
            <Pressable accessibilityRole="button" disabled={rightAction.disabled} onPress={rightAction.onPress} hitSlop={control.hitSlop}>
              <Text style={[styles.actionText, { fontSize: type.secondary }, rightAction.disabled && styles.actionDisabled]}>
                {rightAction.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={styles.field}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.mutedSoft}
          multiline={multiline}
          keyboardType={keyboardType}
          inputMode={inputMode}
          maxLength={maxLength}
          secureTextEntry={secure ? hidden : false}
          autoCapitalize={autoCapitalize}
          editable={editable}
          autoCorrect={autoCapitalize === 'none' ? false : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            { fontSize: type.input },
            multiline && { lineHeight: type.input + 4 },
            multiline && styles.multi,
            rightIcon ? styles.iconPadding : null,
            focused && styles.focused,
            error ? styles.bad : null,
            !editable && styles.readonly,
          ]}
          textAlignVertical={multiline ? 'top' : 'center'}
        />
        {rightIcon ? (
          <View pointerEvents="none" style={styles.accessory}>
            <Icon name={rightIcon} size={20} color={palette.accentDark} />
          </View>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.error, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{ui(error)}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 18,
  },
  label: { fontWeight: '700', color: palette.ink },
  required: { color: palette.danger, fontWeight: '800' },
  optional: { color: palette.muted, fontWeight: '500' },
  field: { position: 'relative' },
  input: {
    ...market.field,
    paddingHorizontal: spacing.lg,
    color: palette.ink,
    includeFontPadding: false,
  },
  iconPadding: { paddingRight: 48 },
  accessory: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: palette.accentDark, fontWeight: '700' },
  actionDisabled: { color: palette.muted },
  focused: {
    borderColor: palette.accent,
    backgroundColor: palette.accentSoft,
  },
  multi: { minHeight: 112, paddingTop: spacing.md, paddingBottom: spacing.md },
  bad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  readonly: { backgroundColor: palette.well, color: palette.inkSecondary },
  error: { color: palette.danger, fontWeight: '600' },
  hint: { color: palette.muted },
});
