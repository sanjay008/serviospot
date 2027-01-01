import { AppVersionFooter } from '@/components/AppVersionFooter';
import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useGetMeQuery } from '@/api';
import { customerMeRecord, personNameFrom, textOf, usablePersonName } from '@/api/mappers';
import { useProfileAvatarUri } from '@/hooks/use-profile-avatar';
import { RoleSwitch } from '@/components/RoleSwitch';
import { Button } from '@/flow2/components/Button';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { ProfileSettings } from '@/flow2/components/ProfileSettings';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

export default function CustomerAccountScreen() {
  const ui = useUiText();
  const { t, customerAccount } = useApp();
  const { signOut, deleteAccount, session, restored } = useSession();
  const type = useType();
  const focused = useIsFocused();
  const meQuery = useGetMeQuery(session.accountId, {
    skip: !focused || !API_ENABLED || !restored || !session.signedIn || session.mode !== 'customer' || session.accountId === undefined,
    refetchOnMountOrArgChange: true,
  });
  const me = session.signedIn ? customerMeRecord(meQuery.data) : null;
  const email = textOf(me, 'email') || customerAccount?.email || '';
  const phone = textOf(me, 'phone', 'phone_number', 'whatsapp_number') || customerAccount?.phone || '';
  const name = personNameFrom(me, phone, email) || usablePersonName(customerAccount?.name, phone, email) || ui('Guest');
  const isGuest = !session.signedIn;
  const avatarUri = useProfileAvatarUri();

  return (
    <Screen style={styles.canvas} header={<Header title={t({ en: 'My profile', nl: 'Mijn profiel' })} back />}>
      <RoleSwitch />

      {isGuest ? (
        <View style={[market.panel, styles.guestWelcome]}>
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
              {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatarImage} contentFit="cover" /> : <Text style={[styles.avatarInitial, { fontSize: type.sectionTitle }]}>{name.charAt(0).toUpperCase()}</Text>}
            </View>
            <View style={styles.profileCopy}>
              <Text style={[styles.name, { fontSize: type.cardTitle }]} numberOfLines={2}>{name}</Text>
              {email ? <Text style={[styles.email, { fontSize: type.small }]} numberOfLines={1}>{email}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t({ en: 'Edit profile', nl: 'Profiel bewerken' })} onPress={() => router.push('/customer/profile-edit' as never)} hitSlop={4} style={styles.editIcon}>
              <Icon name="edit" color={palette.accentDark} size={18} />
            </Pressable>
          </View>
        </View>
      )}

      {isGuest ? <Button label={t({ en: 'Log in / Sign up', nl: 'Inloggen / Registreren' })} onPress={() => router.push('/customer/auth?role=customer' as never)} /> : null}

      {!isGuest ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/customer/profile-edit' as never)} style={styles.personalRow}>
          <View style={styles.rowIcon}><Icon name="person" color={palette.accentDark} size={18} /></View>
          <View style={styles.personalCopy}>
            <Text style={[styles.personalLabel, { fontSize: type.secondary }]}>{t({ en: 'Personal details', nl: 'Persoonlijke gegevens' })}</Text>
            {phone ? <Text style={[styles.personalValue, { fontSize: type.small }]} numberOfLines={1}>{phone}</Text> : null}
          </View>
          <Icon name="chevron" color={palette.mutedSoft} size={16} />
        </Pressable>
      ) : null}

      <ProfileSettings
        showSessionActions={!isGuest}
        onLogout={() => { signOut(); router.replace('/'); }}
        onDeleteAccount={async () => { const result = await deleteAccount(); if (result.ok) router.replace('/customer/auth?role=customer'); else return result.reason; }}
      />
      <AppVersionFooter />
    </Screen>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: palette.bg, paddingTop: 8, gap: 16 },
  guestWelcome: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  guestIcon: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  guestCopy: { flex: 1, gap: 3 },
  guestTitle: { color: palette.ink, fontWeight: '700' },
  guestSubtitle: { color: palette.muted },
  profile: { padding: 16, gap: 10, borderRadius: radius.lg },
  avatar: { width: 46, height: 46, borderRadius: radius.full, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 46, height: 46 },
  avatarInitial: { color: palette.accentDark, fontWeight: '800' },
  profileCopy: { flex: 1, minWidth: 0, gap: 5 },
  name: { color: palette.white, fontWeight: '800', flexShrink: 1 },
  email: { color: palette.accentSoft },
  editIcon: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  personalRow: { ...market.panel, minHeight: 58, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  personalCopy: { flex: 1, gap: 2 },
  personalLabel: { color: palette.ink, fontWeight: '700' },
  personalValue: { color: palette.muted },
});
