import { useReducedMotion } from 'react-native-reanimated';
import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { palette } from '@/flow2/constants/theme';
import { useApp } from '@/state/store';

export default function VendorLayout() {
  const reduceMotion = useReducedMotion();
  const { session, restored } = useApp();
  if (!restored) return null;
  if (!session.signedIn || session.mode !== 'provider') return <Redirect href="/" />;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ animation: reduceMotion ? 'none' : 'slide_from_right', headerShown: false, contentStyle: { backgroundColor: palette.bg } }} />
    </>
  );
}
