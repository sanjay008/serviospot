import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { market } from '@/components/MarketDesign';
import { palette, radius } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { Icon } from './Icon';

type Props = {
  header?: string | null;
  logo?: string | null;
  name: string;
  company: string;
  city: string;
} & ({
  onEdit: () => void;
  status: string;
  approved: boolean;
} | {
  onChange: (kind: 'logo' | 'header', action: 'pick' | 'remove') => void;
  disabled: boolean;
  headerEditable?: boolean;
});

export function VendorIdentity(props: Props) {
  const { header, logo, name, company, city } = props;
  const { onboarding, t } = useApp();
  const type = useType();
  const [failedHeader, setFailedHeader] = useState<string>();
  const [failedLogo, setFailedLogo] = useState<string>();
  const hasHeader = header && header !== failedHeader;
  const businessType = onboarding.type === 'business' ? t('Business') : t('Independent caterer');
  const title = name.trim() || company.trim() || t('Your business name');
  const subtitle = company.trim() && company.trim() !== title ? company.trim() : businessType;

  return (
    <View style={styles.card}>
      <View style={hasHeader ? styles.cover : styles.band}>
        {hasHeader && <Image source={{ uri: header }} style={StyleSheet.absoluteFill} contentFit="cover"
          accessibilityLabel={t('Header image')} onError={() => setFailedHeader(header)} />}
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={styles.frame}>
            <View style={styles.logo}>
              {logo && logo !== failedLogo ? (
                <Image source={{ uri: logo }} style={StyleSheet.absoluteFill} contentFit="contain"
                  accessibilityLabel={t('Profile logo')} onError={() => setFailedLogo(logo)} />
              ) : <Icon name="food" size={32} color={palette.accentDark} />}
            </View>
          </View>
          {'onEdit' in props && (
            <Pressable accessibilityRole="button" onPress={props.onEdit} style={styles.edit}>
              <Icon name="edit" size={16} color={palette.accentDark} />
              <Text style={[styles.action, { fontSize: type.small }]}>{t('Edit profile')}</Text>
            </Pressable>
          )}
        </View>
        <Text style={[styles.name, { fontSize: type.cardTitle }]}>{title}</Text>
        {!!subtitle && <Text style={[styles.meta, { fontSize: type.secondary }]}>{subtitle}</Text>}
        <View style={styles.details}>
          <View style={styles.city}>
            <Icon name="pin" color={palette.accentDark} size={16} />
            <Text style={[styles.meta, { fontSize: type.small }]}>{city.trim() || t('Location not set')}</Text>
          </View>
          {'status' in props && (
            <View style={[styles.badge, props.approved && styles.approved]}>
              <Icon name={props.approved ? 'verified' : 'info'} size={15} color={props.approved ? palette.mintDark : palette.muted} />
              <Text style={[styles.status, { fontSize: type.small }, props.approved && styles.verified]}>{props.status}</Text>
            </View>
          )}
        </View>
        {'onChange' in props && (props.headerEditable === false ? (['logo'] as const) : (['logo', 'header'] as const)).map((kind) => {
          const label = kind === 'logo' ? t('Profile logo') : t('Header image');
          const value = kind === 'logo' ? logo : header;
          return (
            <View key={kind} style={styles.control}>
              <Pressable accessibilityRole="button" disabled={props.disabled} style={styles.pick}
                onPress={() => props.onChange(kind, 'pick')}>
                <Icon name="photo" size={19} color={palette.accentDark} />
                <Text style={[styles.action, { flex: 1, fontSize: type.secondary }]}>{label}</Text>
                <Text style={[styles.action, { fontSize: type.small }]}>{value ? t('Edit') : t({ en: 'Add', nl: 'Toevoegen' })}</Text>
              </Pressable>
              {!!value && (
                <Pressable accessibilityRole="button" accessibilityLabel={t('Remove') + ' ' + label}
                  disabled={props.disabled} onPress={() => props.onChange(kind, 'remove')} style={styles.remove}>
                  <Icon name="trash" size={18} color={palette.danger} />
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...market.panel, borderRadius: radius.xl, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 2.2, maxHeight: 210, backgroundColor: palette.well },
  band: { height: 60, backgroundColor: palette.accentDark },
  body: { paddingHorizontal: 16, paddingBottom: 12, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  frame: { marginTop: -42, width: 92, height: 92, padding: 4, borderRadius: radius.xxl, backgroundColor: palette.surface },
  logo: { flex: 1, borderRadius: radius.xl, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: palette.well, borderColor: palette.line, borderWidth: 1 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, marginTop: 6, minHeight: 44, flexShrink: 1, borderRadius: radius.lg, backgroundColor: palette.accentSoft },
  action: { flexShrink: 1, fontWeight: '700', color: palette.accentDark },
  name: { fontWeight: '800', color: palette.ink },
  meta: { flexShrink: 1, color: palette.inkSecondary },
  details: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 3, minHeight: 28 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 5, flexGrow: 1, flexBasis: 112, minWidth: 0 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.xl, maxWidth: '100%', backgroundColor: palette.well },
  approved: { backgroundColor: palette.mint },
  status: { flexShrink: 1, fontWeight: '700', color: palette.inkSecondary },
  verified: { color: palette.mintDark },
  control: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: palette.line },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 6 },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
