import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/flow2/components/Badge';
import { Icon } from '@/flow2/components/Icon';
import { fontWeight, palette, radius, spacing } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'gold' | 'accent';

export function RequestListCard({
  title,
  subtitle,
  meta,
  status,
  statusTone = 'accent',
  trailing,
  unread,
  unreadLabel,
  onPress,
  disabled,
}: {
  title: string;
  subtitle?: string;
  meta?: string;
  status?: string;
  statusTone?: Tone;
  trailing?: string;
  unread?: boolean;
  unreadLabel?: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const type = useType();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={[styles.rail, unread && styles.railUnread]} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { fontSize: type.secondary, lineHeight: type.secondary + 4 }]} numberOfLines={1}>{title}</Text>
          {trailing ? <Text style={[styles.trailing, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{trailing}</Text> : null}
        </View>
        {subtitle ? <Text style={[styles.subtitle, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{subtitle}</Text> : null}
        {meta ? <Text style={[styles.meta, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{meta}</Text> : null}
        {status || unread ? (
          <View style={styles.statusRow}>
            {status ? <Badge label={status} tone={statusTone} /> : null}
            {unread ? <View accessibilityLabel={unreadLabel} style={styles.dot} /> : null}
          </View>
        ) : null}
      </View>
      {onPress && !disabled ? <Icon name="chevron" color={palette.muted} size={16} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingRight: spacing.md,
    paddingLeft: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  pressed: { borderColor: palette.accentMid, backgroundColor: palette.surfaceRaised },
  rail: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: palette.line },
  railUnread: { backgroundColor: palette.accent },
  body: { flex: 1, minWidth: 0, gap: spacing.xxs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, color: palette.ink, fontWeight: fontWeight.bold },
  trailing: { color: palette.accentDark, fontWeight: fontWeight.bold, flexShrink: 0 },
  subtitle: { color: palette.accentDark, fontWeight: fontWeight.semibold },
  meta: { color: palette.muted, fontWeight: fontWeight.medium },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
});
