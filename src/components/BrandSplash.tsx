import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

const SPLASH_MS = 600;
const artwork = require('../../assets/images/serviospot-splash.png');

export function BrandSplash({ onReady, onFinish }: { onReady: () => void; onFinish: () => void }) {
  const { width, height } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const callbacks = useRef({ onReady, onFinish });

  useEffect(() => {
    callbacks.current = { onReady, onFinish };
  }, [onReady, onFinish]);

  useEffect(() => {
    if (!ready) return;
    callbacks.current.onReady();
    const timer = setTimeout(() => callbacks.current.onFinish(), SPLASH_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  // Limit the crop on wide displays so the embedded wordmark stays visible.
  const artworkWidth = Math.min(width, height * 1.35);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <Image
        source={artwork}
        accessibilityLabel="ServioSpot"
        contentFit="cover"
        style={{ width: artworkWidth, height }}
        onDisplay={() => setReady(true)}
        onError={() => setReady(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#06665A', alignItems: 'center', justifyContent: 'center' },
});
