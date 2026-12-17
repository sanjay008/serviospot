import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/flow2/components/Button';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { palette } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import type { Lang } from '@/flow2/data/types';
import { optionText } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

export function ProfileSettings({ onLogout, onDeleteAccount, showSessionActions = true }: { onLogout: () => void; onDeleteAccount: () => void; showSessionActions?: boolean }) {
  const { lang, setLang, notificationsEnabled, setNotificationsEnabled, t } = useApp();
  const languages = useAppOptions().languages;
  const { setNotify } = useSession();
  const type = useType();
  const insets = useSafeAreaInsets();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'logout' | 'delete' | null>(null);
  const deleting = confirmAction === 'delete';
  const selectedLanguage = languages.find((item) => item.value === lang);
  const languageName = selectedLanguage ? optionText(selectedLanguage.label, lang) : { nl: 'Nederlands', en: 'English', ar: 'العربية' }[lang];
  const dismissConfirm = () => setConfirmAction(null);
  const performConfirm = () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === 'delete') onDeleteAccount();
    if (action === 'logout') onLogout();
  };
  const onToggleNotifications = (enabled: boolean) => {
    setNotificationsEnabled(enabled);
    void setNotify({ push: enabled });
  };

  return (
    <>
      <View style={styles.section}>
        <Text style={[styles.heading, { fontSize: type.caption }]}>{t({ en: 'Preferences', nl: 'Voorkeuren' })}</Text>
        <View style={styles.rows}>
          <SettingsRow icon="globe" label={t({ en: 'Language', nl: 'Taal' })} onPress={() => setLanguageOpen((open) => !open)} trailing={(
            <View style={styles.languageValue}><Text style={[styles.valueText, { fontSize: type.small }]}>{languageName}</Text><Icon name="chevron" color={palette.mutedSoft} size={14} /></View>
          )} />
          {languageOpen ? (
            <View style={styles.options}>
              {languages.map((option) => (
                <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: lang === option.value }} onPress={() => { setLang(option.value as Lang); setLanguageOpen(false); }} style={[styles.option, lang === option.value && styles.optionSelected]}>
                  <Text style={[styles.optionText, { fontSize: type.small }, lang === option.value && styles.optionTextSelected]}>{optionText(option.label, lang)}</Text>
                  {lang === option.value ? <Icon name="check" color={palette.accentDark} size={16} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.settingRow}>
            <View style={styles.rowIcon}><Icon name="chat" color={palette.accentDark} size={17} /></View>
            <Text style={[styles.rowLabel, { fontSize: type.secondary }]}>{t({ en: 'Notifications', nl: 'Meldingen' })}</Text>
            <Switch value={notificationsEnabled} onValueChange={onToggleNotifications} trackColor={{ false: palette.lineStrong, true: palette.accentMid }} thumbColor={notificationsEnabled ? palette.accent : '#FFFFFF'} />
          </View>
          <SettingsRow icon="list" label={t({ en: 'Notification settings', nl: 'Meldingsinstellingen' })} onPress={() => router.push('/notification-settings' as never)} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.heading, { fontSize: type.caption }]}>{t({ en: 'Account', nl: 'Account' })}</Text>
        <View style={styles.rows}>
          <SettingsRow icon="doc" label={t({ en: 'Terms & Conditions', nl: 'Algemene voorwaarden' })} onPress={() => router.push('/account-terms' as never)} />
          <SettingsRow icon="lock" label={t({ en: 'Privacy Policy', nl: 'Privacybeleid' })} onPress={() => router.push('/privacy-policy' as never)} />
        </View>
        {showSessionActions ? (
          <View style={styles.accountActions}>
            <Pressable accessibilityRole="button" onPress={() => setConfirmAction('logout')} style={styles.actionRow}>
              <Icon name="person" color={palette.muted} size={18} />
              <Text style={[styles.actionLabel, { fontSize: type.small }]}>{t({ en: 'Log out', nl: 'Uitloggen' })}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirmAction('delete')} style={styles.actionRow}>
              <Icon name="warning" color={palette.danger} size={18} />
              <Text style={[styles.actionLabel, styles.deleteLabel, { fontSize: type.small }]}>{t({ en: 'Delete account', nl: 'Account verwijderen' })}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <Modal visible={confirmAction !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={dismissConfirm}>
        <View style={[styles.modalRoot, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t({ en: 'Close confirmation', nl: 'Bevestiging sluiten' })} onPress={dismissConfirm} style={styles.backdrop} />
          <View accessibilityViewIsModal style={styles.dialog}>
            <View style={[styles.dialogIcon, deleting && styles.deleteIcon]}><Icon name={deleting ? 'warning' : 'person'} color={deleting ? palette.danger : palette.accentDark} size={23} /></View>
            <Text style={[styles.dialogTitle, { fontSize: type.screenTitle }]}>{deleting ? t({ en: 'Delete your account?', nl: 'Je account verwijderen?' }) : t({ en: 'Log out of ServioSpot?', nl: 'Uitloggen bij ServioSpot?' })}</Text>
            <Text style={[styles.dialogBody, { fontSize: type.secondary, lineHeight: leading(type.secondary, 7) }]}>
              {deleting
                ? t({ en: 'Your account and associated data will be removed. This action cannot be undone.', nl: 'Je account en bijbehorende gegevens worden verwijderd. Dit kan niet ongedaan worden gemaakt.' })
                : t({ en: 'You will return to the customer home and can log in again whenever you need to.', nl: 'Je keert terug naar de startpagina en kunt later opnieuw inloggen.' })}
            </Text>
            <View style={styles.dialogActions}>
              <Button label={t({ en: 'Cancel', nl: 'Annuleren' })} variant="secondary" onPress={dismissConfirm} style={styles.dialogButton} />
              <Button label={deleting ? t({ en: 'Delete account', nl: 'Verwijderen' }) : t({ en: 'Log out', nl: 'Uitloggen' })} variant={deleting ? 'danger' : 'primary'} onPress={performConfirm} style={styles.dialogButton} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function SettingsRow({ icon, label, onPress, trailing }: { icon: IconName; label: string; onPress: () => void; trailing?: React.ReactNode }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.settingRow}>
      <View style={styles.rowIcon}><Icon name={icon} color={palette.accentDark} size={17} /></View>
      <Text style={[styles.rowLabel, { fontSize: type.secondary }]} numberOfLines={1}>{label}</Text>
      {trailing ?? <Icon name="chevron" color={palette.mutedSoft} size={16} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 7, padding: 12, borderRadius: 16, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  heading: { color: palette.muted, fontWeight: '700', paddingHorizontal: 2 },
  rows: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.line },
  settingRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  rowIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft },
  rowLabel: { color: palette.ink, flex: 1, fontWeight: '600' },
  languageValue: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 3 },
  valueText: { color: palette.muted, fontWeight: '600' },
  options: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.line, paddingLeft: 43 },
  option: { minHeight: 42, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionSelected: { backgroundColor: palette.accentSoft, borderRadius: 10 },
  optionText: { color: palette.ink },
  optionTextSelected: { color: palette.accentDark, fontWeight: '700' },
  accountActions: { gap: 2, paddingTop: 4 },
  actionRow: { minHeight: 45, width: '100%', flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  actionLabel: { color: palette.muted, fontWeight: '600' },
  deleteLabel: { color: palette.danger },
  modalRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: '#15122B99' },
  dialog: { width: '100%', maxWidth: 420, alignItems: 'center', borderRadius: 22, padding: 22, backgroundColor: palette.surface, gap: 12 },
  dialogIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft },
  deleteIcon: { backgroundColor: palette.dangerSoft },
  dialogTitle: { color: palette.ink, fontWeight: '800', textAlign: 'center' },
  dialogBody: { color: palette.muted, textAlign: 'center' },
  dialogActions: { width: '100%', flexDirection: 'row', gap: 10, marginTop: 6 },
  dialogButton: { flex: 1, paddingHorizontal: 8 },
});
