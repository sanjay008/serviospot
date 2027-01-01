import { PlaceSetting } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { control, fontWeight, icon, palette, radius, spacing } from '@/flow2/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { leading, useType } from '@/hooks/use-type';

export function Header({
  title,
  subtitle,
  back,
  onBack,
  right,
  prominent = false,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  prominent?: boolean;
}) {
  const ui = useUiText();
  const { gutter, isCompact } = useResponsive();
  const type = useType();
  const titleSize = prominent ? type.prominentTitle : type.screenTitle;
  const subtitleSize = prominent ? type.secondary : type.caption;
  return (
    <View style={[styles.row, { paddingHorizontal: gutter, paddingVertical: isCompact ? spacing.sm : spacing.md }]}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ui('Go back')}
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
          hitSlop={control.hitSlop}
          style={styles.back}>
          <Icon name="back" color={palette.accentDark} size={icon.md} />
        </Pressable>
      ) : <PlaceSetting />}
      <View style={styles.titles}>
        <Text style={[styles.title, { fontSize: titleSize, lineHeight: leading(titleSize, 4) }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { fontSize: subtitleSize, lineHeight: leading(subtitleSize, 5) }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  const type = useType();
  return (
    <View style={styles.page}>
      <Text style={[styles.pageTitle, { fontSize: type.pageTitle, lineHeight: leading(type.pageTitle, 6) }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.pageSub, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: palette.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  back: {
    width: control.icon,
    height: control.icon,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  titles: { flex: 1, gap: 2, minWidth: 0 },
  title: { fontWeight: fontWeight.heavy, color: palette.ink, letterSpacing: -0.3 },
  subtitle: { color: palette.muted, fontWeight: fontWeight.medium },
  right: { flexShrink: 1, alignItems: 'flex-end', maxWidth: '46%' },
  page: { gap: spacing.xs, paddingTop: spacing.sm },
  pageTitle: { fontWeight: fontWeight.heavy, color: palette.ink, letterSpacing: -0.3 },
  pageSub: { color: palette.muted, fontWeight: fontWeight.medium },
});
