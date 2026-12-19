import { useUiText } from '@/localization/useUiText';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette } from '@/constants/theme';
import { useType } from '@/hooks/use-type';

const SPLASH_MS = 600;

export function BrandSplash({ onReady, onFinish }: { onReady: () => void; onFinish: () => void }) {
  const ui = useUiText();
  const insets = useSafeAreaInsets();
  const type = useType();
  const started = useRef(false);

  const ready = () => {
    if (started.current) return;
    started.current = true;
    onReady();
    setTimeout(onFinish, SPLASH_MS);
  };

  return (
    <View style={styles.screen} onLayout={ready}>
      <StatusBar style="light" />
      <Image source={require('../../assets/images/welcome-scene.png')} contentFit="cover" style={StyleSheet.absoluteFill} />
      <View style={styles.center}>
        <Image source={require('../../assets/images/app-logo.png')} contentFit="contain" style={styles.logo} />
        <Text style={[styles.brand, { fontSize: type.pageTitle, lineHeight: type.pageTitle + 6 }]}>ServioSpot</Text>
      </View>
      <Text style={[styles.tagline, { fontSize: type.secondary, lineHeight: type.secondary + 6, marginBottom: Math.max(insets.bottom, 12) + 24 }]}>
        {ui('Find. Compare. Connect.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.ink, justifyContent: 'flex-end' },
  center: { flex: 1, paddingTop: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  logo: { width: 124, maxHeight: '55%', height: 124, borderRadius: 36, marginBottom: 16 },
  brand: { marginTop: 4, color: '#FFFFFF', fontWeight: '700', textAlign: 'center' },
  tagline: { paddingHorizontal: 24, color: '#FFFFFF', fontWeight: '600', textAlign: 'center' },
});
