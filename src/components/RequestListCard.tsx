import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/flow2/components/Badge';
import { Icon } from '@/flow2/components/Icon';
import { palette } from '@/flow2/constants/theme';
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
    gap: 12,
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 12,
    borderRadius: 16,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  pressed: { borderColor: palette.accentMid, backgroundColor: palette.surfaceRaised },
  rail: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: palette.line },
  railUnread: { backgroundColor: palette.accent },
  body: { flex: 1, minWidth: 0, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: palette.ink, fontWeight: '700' },
  trailing: { color: palette.accentDark, fontWeight: '700', flexShrink: 0 },
  subtitle: { color: palette.accentDark, fontWeight: '600' },
  meta: { color: palette.muted, fontWeight: '500' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
});
