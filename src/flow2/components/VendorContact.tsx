import { StyleSheet, Text, View } from 'react-native';

import { recordOf, textOf } from '@/api/mappers';
import { normalizeVendorPhone } from '@/data/format';
import { palette, radius } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';
import { Icon } from './Icon';

type Props = { profile: unknown; onboardingData: unknown };

export function useVendorContact({ profile, onboardingData }: Props) {
  const { session } = useSession();
  const { onboarding } = useApp();
  const sources = [
    { email: session.email, phone: session.phone },
    recordOf(profile, 'profile', 'vendor', 'provider', 'vendor_profile'),
    recordOf(profile, 'user', 'account'),
    recordOf(onboardingData, 'onboarding', 'vendor_onboarding'),
    { email: onboarding.email, phone: onboarding.phone },
  ];
  const email = sources.flatMap((source) => ['email', 'email_address', 'contact_email'].map((key) => textOf(source, key)?.trim()))
    .find((value) => value && !/@dummy\.com$/i.test(value));
  const phone = sources.flatMap((source) => ['phone', 'mobile', 'phone_number', 'mobile_number', 'contact_phone'].map((key) => textOf(source, key)?.trim()))
    .find(Boolean);
  return { email: email ?? '', phone: normalizeVendorPhone(phone ?? '') };
}

export function VendorContact(props: Props) {
  const { t } = useApp();
  const type = useType();
  const { email, phone } = useVendorContact(props);
  const rows = [
    { icon: 'phone', label: t({ en: 'Mobile number', nl: 'Mobiel nummer' }), value: phone },
    { icon: 'mail', label: t({ en: 'Email', nl: 'E-mailadres' }), value: email },
  ] as const;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { fontSize: type.secondary }]}>
        {t({ en: 'Contact details', nl: 'Contactgegevens' })}
      </Text>
      {rows.map(({ icon, label, value }, index) => (
        <View key={icon} style={[styles.row, index > 0 && styles.divider]}>
          <View style={styles.icon}><Icon name={icon} size={19} color={palette.accentDark} /></View>
          <View style={styles.copy}>
            <Text style={{ color: palette.muted, fontSize: type.small }}>{label}</Text>
            <Text selectable style={[styles.value, { fontSize: type.secondary }]}>{value || t('Not set')}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.surface, borderColor: palette.line, borderWidth: 1, borderRadius: radius.xl, paddingHorizontal: 16, paddingVertical: 6 },
  title: { paddingTop: 10, paddingBottom: 4, fontWeight: '800', color: palette.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  divider: { borderTopWidth: 1, borderTopColor: palette.line },
  icon: { backgroundColor: palette.accentSoft, width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 3 },
  value: { color: palette.ink, fontWeight: '600', writingDirection: 'ltr' },
});
