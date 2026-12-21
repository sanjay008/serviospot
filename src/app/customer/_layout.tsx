import { useReducedMotion } from 'react-native-reanimated';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { palette } from '@/flow2/constants/theme';

export default function CustomerLayout() {
  const reduceMotion = useReducedMotion();
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ animation: reduceMotion ? 'none' : 'slide_from_right', headerShown: false, contentStyle: { backgroundColor: palette.bg } }} />
    </>
  );
}
