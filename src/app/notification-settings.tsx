import { Linking, StyleSheet, Switch, Text, View } from 'react-native';

import { market } from '@/components/MarketDesign';
import { useNotificationPreferences } from '@/components/NotificationSetup';
import type { NotifyPrefs } from '@/data/types';
import { Button } from '@/flow2/components/Button';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';

export default function NotificationSettings() {
  const ui = useUiText();
  const type = useType();
  const { prefs, ready, enabled, error, disabled, loading, retry, change, blocked } = useNotificationPreferences();

  function row(key: keyof NotifyPrefs, title: string, icon: IconName, first = false) {
    const channel = key === 'push' || key === 'email';
    const inactive = key !== 'push' && !prefs.push;
    const checked = prefs[key];
    return (
      <View style={[styles.row, !first && styles.divider, inactive && styles.inactive]}>
        <View style={channel ? styles.icon : styles.smallIcon}>
          <Icon name={icon} color={channel ? palette.accentDark : palette.muted} size={channel ? 21 : 18} />
        </View>
        <Text style={[styles.label, { fontSize: channel ? type.body : type.secondary }]}>{title}</Text>
        <Switch accessibilityLabel={title} disabled={disabled || inactive} value={checked}
          onValueChange={(value) => void change(key, value)}
          trackColor={{ false: palette.lineStrong, true: palette.accentMid }}
          thumbColor={checked ? palette.accent : palette.white} />
      </View>
    );
  }

  return (
    <Screen loading={loading} header={<Header title={ui('Notifications')} back />}>
      {!enabled ? <Notice tone="info" body={ui('Sign in to manage notifications.')} /> : !ready ? (
        <>
          <Notice tone="error" body={ui('Could not load notification settings.')} />
          <Button label={ui('Try again')} variant="secondary" onPress={() => void retry()} />
        </>
      ) : (
        <>
          <Text style={[market.sectionTitle, { fontSize: type.sectionTitle }]}>{ui('Delivery methods')}</Text>
          <View style={market.panel}>
            {row('push', ui('Push notifications'), 'bell', true)}
            {row('email', ui('Email'), 'mail')}
          </View>
          {error ? <Notice tone="error" body={error} /> : null}
          {blocked ? (
            <>
              {!error ? <Notice tone="info" body={ui('Notification permission is blocked. Allow notifications in your phone settings.')} /> : null}
              <Button variant="secondary" label={ui('Open phone settings')} onPress={() => void Linking.openSettings()} />
            </>
          ) : null}
          <Text style={[market.sectionTitle, styles.topics, { fontSize: type.sectionTitle }]}>{ui('Notification categories')}</Text>
          <View style={market.panel}>
            {row('requests', ui('Requests and leads'), 'inbox', true)}
            {row('messages', ui('Messages'), 'chat')}
            {row('proposals', ui('Proposals'), 'doc')}
            {row('reviews', ui('Reviews'), 'star')}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  label: { flex: 1, fontWeight: '600', color: palette.ink },
  icon: { width: 38, height: 38, borderRadius: 13, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  smallIcon: { width: 26, alignItems: 'center' },
  inactive: { opacity: 0.5 },
  topics: { marginTop: 8 },
});
