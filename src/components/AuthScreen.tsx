import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { palette } from '@/constants/theme';
import { leading, useType } from '@/hooks/use-type';

export const authButton = { borderRadius: 28 };

export function AuthScreen({ children, back, scroll = true }: { children: React.ReactNode; back?: boolean; scroll?: boolean }) {
  const ui = useUiText();
  return (
    <Screen canvas={palette.surface} scroll={scroll} style={[styles.surface, !scroll && styles.center]}>
      <View style={styles.topbar}>
        {back ? <Pressable accessibilityRole="button" accessibilityLabel={ui('Go back')} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}><Icon name="back" color={palette.ink} size={18} /></Pressable> : <View style={styles.backSpacer} />}
        <View style={styles.brandInline}><View style={styles.brandIcon}><Icon name="pin" color={palette.white} size={17} /></View><Text style={styles.brandInlineText}>ServioSpot</Text></View>
        <View style={styles.backSpacer} />
      </View>
      {children}
      <View style={styles.legalLinks}>
        <Pressable accessibilityRole="link" onPress={() => router.push('/account-terms' as never)}><Text style={styles.legalText}>{ui('Terms & Conditions')}</Text></Pressable>
        <Text style={styles.legalDot}>·</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/privacy-policy' as never)}><Text style={styles.legalText}>{ui('Privacy Policy')}</Text></Pressable>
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
    <View style={styles.titles}>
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
  surface: { backgroundColor: palette.surface },
  center: { flex: 1, justifyContent: 'center' },
  topbar: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.bg },
  backSpacer: { width: 36, height: 36 },
  brandInline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  brandInlineText: { color: palette.ink, fontSize: 16, fontWeight: '800' },
  legalLinks: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  legalText: { color: palette.muted, fontSize: 12, fontWeight: '600' },
  legalDot: { color: palette.mutedSoft },
  brand: { alignItems: 'center', gap: 8, paddingTop: 36, paddingBottom: 12 },
  word: { fontWeight: '700', color: palette.ink },
  titles: { gap: 4, paddingTop: 12, paddingBottom: 8 },
  title: { fontWeight: '700', color: palette.ink },
  tag: { color: palette.muted, textAlign: 'center' },
  tagLeft: { textAlign: 'left' },
  linkHit: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { color: palette.muted, textAlign: 'center' },
  linkStrong: { color: palette.accentDark, fontWeight: '700' },
});
