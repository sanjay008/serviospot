import { useState, type ReactNode } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { market } from '@/components/MarketDesign';
import { useNotificationPreferences } from '@/components/NotificationSetup';
import type { NotifyPrefs } from '@/data/types';
import { Button } from '@/flow2/components/Button';
import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';

type Props = {
  field: keyof NotifyPrefs;
  title: string;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
};

export function NotificationRow({ field, title, style, children }: Props) {
  const { prefs, disabled, granted, change } = useNotificationPreferences();
  const [dialog, setDialog] = useState<'allow' | 'blocked' | null>(null);
  const ui = useUiText();
  const type = useType();
  const checked = prefs[field];
  const inactive = disabled || (field !== 'push' && !prefs.push);
  const blocked = dialog === 'blocked';
  const close = () => setDialog(null);

  async function save(value: boolean) {
    if (await change(field, value) === 'blocked') setDialog('blocked');
  }

  function toggle(value: boolean) {
    if (inactive || value === checked) return;
    if (field === 'push' && value && granted) setDialog('allow');
    else void save(value);
  }

  function confirm() {
    close();
    if (blocked) void Linking.openSettings();
    else void save(true);
  }

  return (
    <>
      <Pressable accessibilityRole="switch" accessibilityLabel={title}
        accessibilityState={{ checked, disabled: inactive }} disabled={inactive}
        onPress={() => toggle(!checked)} style={({ pressed }) => [style, pressed && styles.pressed]}>
        {children}
        <Switch accessible={false} disabled={inactive} value={checked} onValueChange={toggle}
          trackColor={{ false: palette.lineStrong, true: palette.accentMid }}
          thumbColor={checked ? palette.accent : palette.white} />
      </Pressable>
      {dialog && (
        <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
          <View style={styles.root}>
            <Pressable accessible={false} style={styles.backdrop} onPress={close} />
            <ScrollView accessibilityViewIsModal style={[styles.dialog, market.dialog]} contentContainerStyle={styles.content}>
              <View style={styles.icon}><Icon name="bell" size={25} color={palette.accentDark} /></View>
              <Text accessibilityRole="header" style={[styles.title, { fontSize: type.screenTitle }]}>
                {blocked ? ui('Push notifications') : ui('Allow notifications?')}
              </Text>
              <Text style={[styles.body, { fontSize: type.body, lineHeight: leading(type.body, 6) }]}>
                {blocked ? ui('Notification permission is blocked. Allow notifications in your phone settings.') : ui('Turn on push, email and all notification categories?')}
              </Text>
              <Button label={blocked ? ui('Open phone settings') : ui('Allow')} onPress={confirm} />
              <Button label={ui('Cancel')} variant="secondary" onPress={close} />
            </ScrollView>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.65 },
  root: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 56 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: palette.overlay },
  dialog: { width: '100%', maxWidth: 420, flexGrow: 0, backgroundColor: palette.surface },
  content: { padding: 24, gap: 12 },
  icon: { alignSelf: 'center', backgroundColor: palette.accentSoft, padding: 14, borderRadius: radius.full },
  title: { textAlign: 'center', fontWeight: '800', color: palette.ink },
  body: { textAlign: 'center', color: palette.muted, marginBottom: 8 },
});
