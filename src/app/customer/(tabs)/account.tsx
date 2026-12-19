import { AppVersionFooter } from '@/components/AppVersionFooter';
import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useGetMeQuery } from '@/api';
import { textOf } from '@/api/mappers';
import { RoleSwitch } from '@/components/RoleSwitch';
import { Button } from '@/flow2/components/Button';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { ProfileSettings } from '@/flow2/components/ProfileSettings';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

export default function CustomerAccountTab() {
  const ui = useUiText();
  const { t, customerAccount } = useApp();
  const { signOut, deleteAccount, session, restored } = useSession();
  const type = useType();
  const meQuery = useGetMeQuery(session.accountId, { skip: !API_ENABLED || !restored || !session.signedIn || session.accountId === undefined });
  const me = session.signedIn ? meQuery.data ?? null : null;
  const name = textOf(me, 'full_name', 'name') || customerAccount?.name || ui('Guest');
  const email = textOf(me, 'email') || customerAccount?.email || '';
  const phone = textOf(me, 'phone', 'phone_number') || customerAccount?.phone || '';
  const isGuest = !session.signedIn;

  return (
    <Screen style={styles.canvas} header={<Header title={t({ en: 'My profile', nl: 'Mijn profiel' })} subtitle={t({ en: 'Account and preferences', nl: 'Account en voorkeuren' })} />}>
      <RoleSwitch />

      {isGuest ? (
        <View style={[styles.guestWelcome, market.panel, { padding: 16 }]}>
          <View style={styles.guestIcon}><Icon name="person" color={palette.accentDark} size={21} /></View>
          <View style={styles.guestCopy}>
            <Text style={[styles.guestTitle, { fontSize: type.secondary }]}>{t({ en: 'Welcome to ServioSpot', nl: 'Welkom bij ServioSpot' })}</Text>
            <Text style={[styles.guestSubtitle, { fontSize: type.small }]}>{t({ en: 'Sign in to manage your profile and requests.', nl: 'Log in om je profiel en aanvragen te beheren.' })}</Text>
          </View>
        </View>
      ) : (
        <View style={[market.hero, styles.profile]}>
          <View style={market.profileRow}>
            <View style={styles.avatar}>
              {customerAccount?.photo ? <Image source={{ uri: customerAccount.photo }} style={styles.avatarImage} contentFit="cover" /> : <Text style={[styles.avatarInitial, { fontSize: type.sectionTitle }]}>{name.charAt(0).toUpperCase()}</Text>}
            </View>
            <View style={styles.profileCopy}>
              <View style={styles.nameLine}>
                <Text style={[styles.name, { fontSize: type.cardTitle, color: palette.white }]} numberOfLines={2}>{name}</Text>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t({ en: 'Edit profile', nl: 'Profiel bewerken' })} onPress={() => router.push('/customer/profile-edit' as never)} style={styles.editIcon}>
              <Icon name="edit" color={palette.accentDark} size={18} />
            </Pressable>
          </View>
          <View style={market.profileDetails}>
            <View style={styles.badge}><Text style={[styles.badgeText, { fontSize: type.micro }]}>{t({ en: 'Customer', nl: 'Klant' })}</Text></View>
            {email ? <Text style={[styles.email, { fontSize: type.small }]} numberOfLines={1}>{email}</Text> : null}
          </View>
        </View>
      )}

      {isGuest ? <Button label={t({ en: 'Log in / Sign up', nl: 'Inloggen / Registreren' })} onPress={() => router.push('/customer/auth?role=customer' as never)} /> : null}

      {!isGuest ? (
        <View style={market.section}>
          <Text style={[market.sectionTitle, { fontSize: type.caption }]}>{t({ en: 'Personal information', nl: 'Persoonlijke informatie' })}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/customer/profile-edit' as never)} style={styles.personalRow}>
            <View style={styles.rowIcon}><Icon name="person" color={palette.accentDark} size={18} /></View>
            <View style={styles.personalCopy}>
              <Text style={[styles.personalLabel, { fontSize: type.secondary }]}>{t({ en: 'Personal details', nl: 'Persoonlijke gegevens' })}</Text>
              {phone ? <Text style={[styles.personalValue, { fontSize: type.small }]} numberOfLines={1}>{phone}</Text> : null}
            </View>
            <Icon name="chevron" color={palette.mutedSoft} size={16} />
          </Pressable>
        </View>
      ) : null}

      <ProfileSettings
        showSessionActions={!isGuest}
        onLogout={() => { signOut(); router.replace('/'); }}
        onDeleteAccount={async () => { const result = await deleteAccount(); if (result.ok) router.replace('/'); }}
      />
      <AppVersionFooter />
    </Screen>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: palette.bg },
  guestWelcome: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  guestIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  guestCopy: { flex: 1, gap: 3 },
  guestTitle: { color: palette.ink, fontWeight: '700' },
  guestSubtitle: { color: palette.muted },
  profile: { padding: 16, gap: 14 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 58, height: 58 },
  avatarInitial: { color: palette.accentDark, fontWeight: '800' },
  profileCopy: { flex: 1, minWidth: 0, gap: 5 },
  nameLine: { alignItems: 'flex-start', gap: 8, minWidth: 0 },
  name: { color: palette.ink, fontWeight: '800', flexShrink: 1 },
  email: { flexGrow: 1, flexBasis: 140, textAlign: 'right', color: palette.accentSoft },
  badge: { maxWidth: '100%', backgroundColor: palette.accentSoft, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { color: palette.accentDark, fontWeight: '700' },
  editIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  personalRow: { ...market.panel, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 11 },
  rowIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  personalCopy: { flex: 1, gap: 2 },
  personalLabel: { color: palette.ink, fontWeight: '700' },
  personalValue: { color: palette.muted },
});
