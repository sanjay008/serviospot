import { AuthLanguageMenu } from '@/components/AuthLanguageMenu';
import { market, PlaceSetting } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { control, fontWeight, icon, palette, radius, spacing } from '@/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export const authButton = { borderRadius: radius.full };

export function AuthScreen({ children, back, scroll = true }: { children: React.ReactNode; back?: boolean; scroll?: boolean }) {
  const ui = useUiText();
  return (
    <Screen canvas={palette.bg} scroll={scroll} style={[styles.surface, !scroll && styles.center]}>
      <View style={styles.topbar}>
        {back ? <Pressable accessibilityRole="button" accessibilityLabel={ui('Go back')} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}><Icon name="back" color={palette.accentDark} size={icon.md} /></Pressable> : <View style={styles.backSpacer} />}
        <View style={[styles.brandInline, { marginLeft: 'auto' }]}><PlaceSetting /><Text style={styles.brandInlineText}>ServioSpot</Text></View>
        <AuthLanguageMenu />
      </View>
      {children}
      <View style={styles.legalLinks}>
        <Pressable accessibilityRole="link" style={({ pressed }) => [styles.legalLink, pressed && styles.legalPressed]} onPress={() => router.push('/account-terms' as never)}><Text style={styles.legalText}>{ui('Terms & Conditions')}</Text></Pressable>
        <Text style={styles.legalDot}>·</Text>
        <Pressable accessibilityRole="link" style={({ pressed }) => [styles.legalLink, pressed && styles.legalPressed]} onPress={() => router.push('/privacy-policy' as never)}><Text style={styles.legalText}>{ui('Privacy Policy')}</Text></Pressable>
      </View>
    </Screen>
  );
}

export function AuthBrand({ subtitle }: { subtitle: string }) {
  const type = useType();
  return (
    <View style={styles.brand}>
      <Icon name="pin" color={palette.accent} size={42} />
      <Text style={[styles.word, { fontSize: type.hero }]}>ServioSpot</Text>
      <Text style={[styles.tag, { fontSize: type.body, lineHeight: leading(type.body, 6) }]}>{subtitle}</Text>
    </View>
  );
}

export function AuthTitle({ title, subtitle }: { title: string; subtitle: string }) {
  const type = useType();
  return (
    <View style={market.hero}>
      <Text style={[styles.title, { fontSize: type.pageTitle }]}>{title}</Text>
      <Text style={[styles.tag, styles.tagLeft, { fontSize: type.body, lineHeight: leading(type.body, 6) }]}>{subtitle}</Text>
    </View>
  );
}

export function AuthLink({ before, action, onPress }: { before: string; action: string; onPress: () => void }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.linkHit}>
      <Text style={[styles.link, { fontSize: type.body }]}>
        {before} <Text style={styles.linkStrong}>{action}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: palette.bg, width: '100%', maxWidth: 560, alignSelf: 'center', gap: spacing.lg },
  center: { flex: 1, justifyContent: 'center' },
  topbar: { minHeight: control.icon, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: control.icon, height: control.icon, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  backSpacer: { width: control.icon, height: control.icon },
  brandInline: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandIcon: { width: 28, height: 28, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  brandInlineText: { flexShrink: 1, color: palette.ink, fontSize: 16, fontWeight: fontWeight.heavy },
  legalLinks: { flexWrap: 'wrap', minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  legalLink: { minHeight: control.heightSm, justifyContent: 'center' },
  legalPressed: { opacity: 0.65 },
  legalText: { color: palette.accent, textDecorationLine: 'underline', fontSize: 12, fontWeight: fontWeight.bold },
  legalDot: { color: palette.mutedSoft },
  brand: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xxxl, paddingBottom: spacing.md },
  word: { fontWeight: fontWeight.bold, color: palette.ink },
  titles: { gap: spacing.xxs, paddingTop: spacing.md, paddingBottom: spacing.sm },
  title: { fontWeight: fontWeight.heavy, color: palette.white, letterSpacing: -0.4 },
  tag: { color: palette.muted, textAlign: 'center' },
  tagLeft: { textAlign: 'left', color: palette.mint },
  linkHit: { minHeight: control.heightSm, alignItems: 'center', justifyContent: 'center' },
  link: { color: palette.muted, textAlign: 'center' },
  linkStrong: { color: palette.accentDark, fontWeight: fontWeight.bold },
});
