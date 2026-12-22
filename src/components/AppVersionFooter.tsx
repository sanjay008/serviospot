import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { palette } from '@/constants/theme';

function runningUpdateLabel() {
  if (__DEV__) return 'Development';
  if (Updates.isEmbeddedLaunch) return 'Bundled';
  if (!Updates.updateId) return '—';

  // UTC keeps the release date consistent across devices. The ID distinguishes same-day releases.
  const date = Updates.createdAt?.toISOString().slice(2, 10).replace(/-/g, '.');
  return [date, Updates.updateId.slice(0, 8)].filter(Boolean).join(' · ');
}

export function AppVersionFooter() {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;

  return (
    <View style={styles.footer}>
      <Text style={styles.label}>
        Version {Application.nativeApplicationVersion ?? '—'} Build {Application.nativeBuildVersion ?? '—'}
      </Text>
      <Text style={styles.label}>OTA {runningUpdateLabel()} - App</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: 'center', paddingVertical: 6, gap: 2 },
  label: { color: palette.muted, fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
