import { NotificationRow } from '@/components/NotificationRow';
import { useUiText } from '@/localization/useUiText';
import { market } from '@/components/MarketDesign';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/flow2/components/Button';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import type { Lang } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useNotificationPreferences } from '@/components/NotificationSetup';

const languageNames: Record<Lang, string> = { en: 'English', nl: 'Dutch', ar: 'Arabic' };

export function ProfileSettings({ sectionTitle, onLogout, onDeleteAccount, showSessionActions = true, deleteWarning }: { sectionTitle?: string; onLogout: () => void; onDeleteAccount: () => Promise<string | undefined>; showSessionActions?: boolean; deleteWarning?: string }) {
  const { lang, setLang, t } = useApp();
  const languages = useAppOptions().languages;
  const { prefs, ready, error, blocked } = useNotificationPreferences();
  const type = useType();
  const insets = useSafeAreaInsets();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'logout' | 'delete' | null>(null);
  const deleting = confirmAction === 'delete';
  const ui = useUiText();
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const dismissConfirm = () => {
    if (busy) return;
    setDeleteError('');
    setConfirmAction(null);
  };
  const performConfirm = async () => {
    if (busy) return;
    if (!deleting) {
      dismissConfirm();
      onLogout();
      return;
    }
    setBusy(true);
    setDeleteError('');
    try {
      const reason = await onDeleteAccount();
      if (reason) setDeleteError(reason);
      else setConfirmAction(null);
    } catch {
      setDeleteError('Account deletion was not confirmed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={market.section}>
        <Text style={[market.sectionTitle, { fontSize: type.caption }]}>{sectionTitle ?? t({ en: 'Preferences', nl: 'Voorkeuren' })}</Text>
        <View style={styles.rows}>
          <SettingsRow first icon="globe" label={t({ en: 'Language', nl: 'Taal' })} onPress={() => setLanguageOpen((open) => !open)} trailing={(
            <View style={styles.languageValue}><Text style={[styles.valueText, { fontSize: type.small }]}>{languageNames[lang]}</Text><Icon name="chevron" color={palette.mutedSoft} size={14} /></View>
          )} />
          {languageOpen ? (
            <View style={styles.options}>
              {languages.map((option) => (
                <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: lang === option.value }} onPress={() => { setLang(option.value as Lang); setLanguageOpen(false); }} style={[styles.option, lang === option.value && styles.optionSelected]}>
                  <Text style={[styles.optionText, { fontSize: type.small }, lang === option.value && styles.optionTextSelected]}>{languageNames[option.value as Lang]}</Text>
                  {lang === option.value ? <Icon name="check" color={palette.accentDark} size={16} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
          {showSessionActions && ready ? (
            <NotificationRow field="push" title={t({ en: 'Push notifications', nl: 'Pushmeldingen' })} style={styles.settingRow}>
              <View style={styles.rowIcon}><Icon name="bell" color={palette.accentDark} size={17} /></View>
              <Text style={[styles.rowLabel, { fontSize: type.secondary }]}>{t({ en: 'Push notifications', nl: 'Pushmeldingen' })}</Text>
            </NotificationRow>
          ) : null}
          {ready && (error || (blocked && prefs.push)) ? <Text style={{ color: palette.danger, padding: 12 }}>{error || t({ en: 'Push notifications are blocked in phone settings.', nl: 'Pushmeldingen zijn geblokkeerd in je telefooninstellingen.' })}</Text> : null}
          <SettingsRow icon="list" label={t({ en: 'Notification settings', nl: 'Meldingsinstellingen' })} onPress={() => router.push('/notification-settings' as never)} />
          <SettingsRow icon="ticket" label={t({ en: 'Send a ticket', nl: 'Ticket versturen' })} onPress={() => router.push('/ticket' as never)} />
        </View>
      </View>

      <View style={market.section}>
        <Text style={[market.sectionTitle, { fontSize: type.caption }]}>{t({ en: 'Account', nl: 'Account' })}</Text>
        <View style={styles.rows}>
          <SettingsRow first icon="doc" label={t({ en: 'Terms & Conditions', nl: 'Algemene voorwaarden' })} onPress={() => router.push('/account-terms' as never)} />
          <SettingsRow icon="lock" label={t({ en: 'Privacy Policy', nl: 'Privacybeleid' })} onPress={() => router.push('/privacy-policy' as never)} />
          {showSessionActions ? (
            <View style={styles.accountActions}>
              <Pressable accessibilityRole="button" onPress={() => setConfirmAction('logout')} style={styles.actionRow}>
                <Icon name="person" color={palette.muted} size={18} />
                <Text style={[styles.actionLabel, { fontSize: type.secondary }]}>{t({ en: 'Log out', nl: 'Uitloggen' })}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setConfirmAction('delete')} style={styles.actionRow}>
                <Icon name="warning" color={palette.danger} size={18} />
                <Text style={[styles.actionLabel, styles.deleteLabel, { fontSize: type.secondary }]}>{t({ en: 'Delete account', nl: 'Account verwijderen' })}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>

      <Modal visible={confirmAction !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={dismissConfirm}>
        <View style={[styles.modalRoot, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t({ en: 'Close confirmation', nl: 'Bevestiging sluiten' })} onPress={dismissConfirm} style={styles.backdrop} />
          <ScrollView accessibilityViewIsModal style={[styles.dialog, market.dialog]} contentContainerStyle={styles.dialogContent}>
            <View style={[styles.dialogIcon, deleting && styles.deleteIcon]}><Icon name={deleting ? 'warning' : 'person'} color={deleting ? palette.danger : palette.accentDark} size={23} /></View>
            <Text style={[styles.dialogTitle, { fontSize: type.screenTitle }]}>{deleting ? t({ en: 'Delete your account?', nl: 'Je account verwijderen?' }) : t({ en: 'Log out of ServioSpot?', nl: 'Uitloggen bij ServioSpot?' })}</Text>
            <Text style={[styles.dialogBody, { fontSize: type.secondary, lineHeight: leading(type.secondary, 7) }]}>
              {deleting
                ? [ui('Deleting your account deactivates it. To sign in or register again with the same email or phone number, you will need to contact admin.'), deleteWarning].filter(Boolean).join(' ')
                : t({ en: 'You will return to the customer home and can log in again whenever you need to.', nl: 'Je keert terug naar de startpagina en kunt later opnieuw inloggen.' })}
            </Text>
            {!!deleteError && <Text accessibilityRole="alert" style={styles.deleteLabel}>{ui(deleteError)}</Text>}
            <View style={styles.dialogActions}>
              <Button label={t({ en: 'Cancel', nl: 'Annuleren' })} variant="secondary" disabled={busy} onPress={dismissConfirm} style={styles.dialogButton} />
              <Button label={deleting ? t({ en: 'Delete account', nl: 'Verwijderen' }) : t({ en: 'Log out', nl: 'Uitloggen' })} variant={deleting ? 'danger' : 'primary'} loading={busy} onPress={performConfirm} style={styles.dialogButton} />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function SettingsRow({ icon, label, onPress, trailing, first }: { first?: boolean; icon: IconName; label: string; onPress: () => void; trailing?: React.ReactNode }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.settingRow, first && { borderTopWidth: 0 }]}>
      <View style={styles.rowIcon}><Icon name={icon} color={palette.accentDark} size={17} /></View>
      <Text style={[styles.rowLabel, { fontSize: type.secondary }]} numberOfLines={2}>{label}</Text>
      {trailing ?? <Icon name="chevron" color={palette.mutedSoft} size={16} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rows: { ...market.panel, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 3 },
  settingRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  rowIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft },
  rowLabel: { color: palette.ink, flex: 1, fontWeight: '600' },
  languageValue: { maxWidth: '46%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 3 },
  valueText: { flexShrink: 1, color: palette.inkSecondary, fontWeight: '600' },
  options: { paddingStart: 43, paddingBottom: 8 },
  option: { minHeight: 42, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionSelected: { backgroundColor: palette.accentSoft, borderRadius: radius.md },
  optionText: { flexShrink: 1, color: palette.ink },
  optionTextSelected: { color: palette.accentDark, fontWeight: '700' },
  accountActions: { gap: 0 },
  actionRow: { paddingVertical: 8, minHeight: 52, width: '100%', flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  actionLabel: { flex: 1, color: palette.inkSecondary, fontWeight: '600' },
  deleteLabel: { color: palette.danger },
  modalRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: palette.overlay },
  dialog: { width: '100%', maxWidth: 420, flexGrow: 0, borderRadius: radius.xxl, backgroundColor: palette.surface },
  dialogContent: { alignItems: 'center', padding: 22, gap: 12 },
  dialogIcon: { width: 52, height: 52, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft },
  deleteIcon: { backgroundColor: palette.dangerSoft },
  dialogTitle: { color: palette.ink, fontWeight: '800', textAlign: 'center' },
  dialogBody: { color: palette.muted, textAlign: 'center' },
  dialogActions: { width: '100%', flexDirection: 'row', gap: 10, marginTop: 6 },
  dialogButton: { flex: 1, paddingHorizontal: 8 },
});
