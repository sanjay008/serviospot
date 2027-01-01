import { StyleSheet, Text, View } from 'react-native';

import { palette, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export function Field({ label, hint, required = false, children }: { label?: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  const type = useType();
  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}{required ? <Text style={styles.required}> *</Text> : null}</Text> : null}
      {children}
      {hint ? <Text style={[styles.hint, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { fontWeight: '700', color: palette.ink },
  required: { color: palette.danger, fontWeight: '800' },
  hint: { color: palette.muted },
});
