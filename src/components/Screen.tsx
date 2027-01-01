import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, spacing } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';

export function Screen({
  children,
  header,
  footer,
  scroll = true,
  refresh,
  onRefresh,
  loading = false,
  refreshing = false,
  canvas,
  style,
}: {
  children?: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  tab?: boolean;
  refresh?: boolean;
  onRefresh?: () => void;
  loading?: boolean;
  refreshing?: boolean;
  canvas?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const ui = useUiText();
  const insets = useSafeAreaInsets();
  const { gutter, maxWidth, width } = useResponsive();
  const bottom = footer ? spacing.xl : insets.bottom + spacing.xxl;
  const frame = { width: '100%' as const, maxWidth, alignSelf: 'center' as const };
  const topSpace = width < 360 ? spacing.md : width >= 768 ? spacing.xl : spacing.lg;
  const body = loading ? (
    <View style={[styles.flex, styles.body, styles.loader, { paddingHorizontal: gutter }]}>
      <ActivityIndicator size="large" color={palette.accent} accessibilityLabel={ui('Loading')} />
    </View>
  ) : scroll ? (
    <ScrollView
      style={[styles.flex, styles.body]}
      contentContainerStyle={{ paddingBottom: bottom, flexGrow: 1 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      showsVerticalScrollIndicator={false}
      alwaysBounceVertical={!!(refresh || onRefresh)}
      refreshControl={
        refresh || onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={() => onRefresh?.()} tintColor={palette.accent} colors={[palette.accent]} progressBackgroundColor={palette.surface} />
        ) : undefined
      }>
      <View style={[styles.content, frame, { paddingHorizontal: gutter, paddingTop: topSpace }, style]}>{children}</View>
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.body, styles.content, frame, { paddingHorizontal: gutter, paddingTop: topSpace }, style, { paddingBottom: footer ? 0 : insets.bottom }]}>{children}</View>
  );

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: canvas ?? palette.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.flex, { backgroundColor: canvas ?? palette.bg, paddingTop: insets.top }]}>
        {header ? <View style={frame}>{header}</View> : null}
        {body}
        {footer ? (
          <View style={[market.dock, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={[frame, { paddingHorizontal: gutter }]}>{footer}</View>
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { backgroundColor: palette.bg },
  content: { gap: spacing.lg },
  loader: { alignItems: 'center', justifyContent: 'center' },
  footer: { paddingTop: 12, backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.line },
});
