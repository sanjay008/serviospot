import { createContext, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const FloatingBarHeight = createContext(0);

export const barHeight = 86;
export const barInset = 14;

export function useTabBarStyle() {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 10);
  const side = Math.max(insets.left, insets.right) + barInset;

  return useMemo(() => ({
    position: 'absolute' as const,
    backgroundColor: 'transparent',
    borderTopWidth: 0,
    height: barHeight + bottom,
    paddingHorizontal: side,
    paddingBottom: bottom,
    elevation: 0,
    shadowOpacity: 0,
  }), [bottom, side]);
}
