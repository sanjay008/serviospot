import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/flow2/components/Button';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export function EmptyState({
  icon = 'search',
  title,
  body,
  action,
  actionVariant = 'secondary',
  onAction,
}: {
  icon?: IconName;
  title: string;
  body: string;
  action?: string;
  actionVariant?: 'primary' | 'secondary';
  onAction?: () => void;
}) {
  const type = useType();
  return (
    <View style={[styles.wrap, { alignSelf: 'center', width: '100%', maxWidth: 480 }]}>
      <View style={[styles.icon, { borderRadius: 40, borderWidth: 4, borderColor: palette.accentSoft }]}>
        <Icon name={icon} color={palette.accent} size={26} />
      </View>
      <Text style={[styles.title, { fontSize: type.sectionTitle, lineHeight: leading(type.sectionTitle, 6) }]}>{title}</Text>
      <Text style={[styles.body, { fontSize: type.body, lineHeight: leading(type.body, 7) }]}>{body}</Text>
      {action && onAction ? <Button label={action} onPress={onAction} variant={actionVariant} style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.lg,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.xl,
    backgroundColor: palette.accentSoft,
    borderWidth: 1,
    borderColor: palette.accentMid,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: { fontWeight: '800', color: palette.ink, textAlign: 'center' },
  body: { color: palette.muted, textAlign: 'center', maxWidth: 320 },
  action: { alignSelf: 'center', minWidth: 160, marginTop: spacing.xs },
});
