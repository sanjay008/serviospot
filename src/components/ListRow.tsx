import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { palette, radius, spacing } from '@/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export function ListRow({ title, subtitle, onPress, icon, trailing }: { title: string; subtitle?: string; onPress?: () => void; icon?: IconName; trailing?: string }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      {icon ? (
        <View style={styles.well}>
          <Icon name={icon} color={palette.accent} size={18} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text style={[styles.title, { fontSize: type.cardTitle, lineHeight: leading(type.cardTitle, 4) }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { fontSize: type.caption, lineHeight: leading(type.caption, 5) }]}>{subtitle}</Text> : null}
      </View>
      {trailing ? <Text style={[styles.trailing, { fontSize: type.secondary }]}>{trailing}</Text> : null}
      {onPress ? <Icon name="chevron" color={palette.muted} size={16} /> : null}
    </Pressable>
  );
}

export function ToggleRow({ title, subtitle, value, onChange, disabled = false }: { title: string; subtitle?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const type = useType();
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.title, { fontSize: type.cardTitle, lineHeight: leading(type.cardTitle, 4) }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { fontSize: type.caption, lineHeight: leading(type.caption, 5) }]}>{subtitle}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: palette.accent, false: palette.line }} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  well: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentMid, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2, minWidth: 0 },
  title: { color: palette.ink, fontWeight: '600' },
  subtitle: { color: palette.muted },
  trailing: { color: palette.muted },
});
