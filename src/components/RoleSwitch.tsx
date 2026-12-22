import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from 'react-native-reanimated';
import { Icon } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { palette } from '@/flow2/constants/theme';
import { useApp as useSession } from '@/state/store';
import { useAccountSwitch } from '@/hooks/use-account-switch';
import { useApp as useFlow } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

export function RoleSwitch() {
  const ui = useUiText();
  const { session } = useSession();
  const { t } = useFlow();
  const type = useType();
  const { switchAccount, pendingRole } = useAccountSwitch();
  const [error, setError] = useState('');
  const active = session.signedIn && session.mode === 'provider' ? 'vendor' : 'customer';

  const choose = async (next: 'customer' | 'vendor') => {
    if (pendingRole || next === active) return;
    setError('');
    if (!session.signedIn) {
      router.push(`/customer/auth?role=${next}` as never);
      return;
    }
    const result = await switchAccount(next);
    if (!result.ok) {
      if (result.expiredAuth) {
        router.push(`/customer/auth?role=${next}` as never);
        return;
      }
      setError(result.message || ui('Could not switch account. Please try again.'));
      return;
    }
    if (next === 'vendor') {
      router.replace('/vendor' as never);
      return;
    }
    const { account } = result;
    if (account.emailRequired || account.profileComplete === false || account.profileComplete === 0 || !account.name) {
      router.replace('/customer/profile-edit?required=1' as never);
      return;
    }
    router.replace(result.destination as never);
  };

  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [progress] = useState(() => new Animated.Value(active === 'vendor' ? 1 : 0));
  const target = pendingRole ?? active;
  const position = target === 'vendor' ? 1 : 0;
  const distance = width / 2;

  useEffect(() => {
    const motion = Animated.timing(progress, {
      toValue: position,
      duration: reducedMotion ? 0 : 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [position, progress, reducedMotion]);

  const resetDrag = () => {
    Animated.timing(progress, { toValue: position, duration: reducedMotion ? 0 : 180, useNativeDriver: true }).start();
  };
  const direction = active === 'vendor' ? -1 : 1;
  const drag = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
      !pendingRole && distance > 0 && dx * direction > 10 && Math.abs(dx) > Math.abs(dy) * 1.6,
    onPanResponderGrant: () => progress.stopAnimation(),
    onPanResponderMove: (_, { dx }) => {
      if (!reducedMotion) progress.setValue(Math.max(0, Math.min(1, position + dx / distance)));
    },
    onPanResponderRelease: (_, { dx }) => {
      if (dx * direction < distance * 0.4) return resetDrag();
      if (!session.signedIn) resetDrag();
      void choose(active === 'customer' ? 'vendor' : 'customer');
    },
    onPanResponderTerminate: resetDrag,
  });

  const modes = [
    { role: 'customer', icon: 'person', label: t({ en: 'Customer', nl: 'Klant' }) },
    { role: 'vendor', icon: 'store', label: t({ en: 'Provider', nl: 'Aanbieder' }) },
  ] as const;
  const rotation = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <View style={styles.card}>
      <View style={styles.track} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} {...drag.panHandlers}>
        <Animated.View pointerEvents="none" style={[styles.thumb, {
          transform: [{ translateX: Animated.multiply(progress, distance) }],
        }]} />
        <View pointerEvents="none" style={styles.arrows}>
          <Animated.View style={{ transform: [{ rotate: rotation }] }}>
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Path d="M3 8h17l-4-4M21 16H4l4 4" fill="none" stroke={palette.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </View>
        {modes.map(({ role, label, icon }) => {
          const selected = target === role;
          const loading = pendingRole === role;
          return (
            <Pressable key={role} accessibilityRole="button" accessibilityLabel={`${ui('Switch account')}, ${label}`}
              accessibilityState={{ selected: active === role, busy: loading, disabled: !!pendingRole }}
              disabled={!!pendingRole} onPress={() => void choose(role)}
              style={({ pressed }) => [styles.segment, pressed && styles.pressed]}>
              <View style={[styles.badge, selected && styles.activeBadge]}>
                {loading ? <ActivityIndicator color={palette.white} size="small" /> :
                  <Icon name={icon} size={17} color={selected ? palette.white : palette.muted} />}
              </View>
              <Text style={[styles.label, { fontSize: type.small }, selected && styles.selected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Notice tone="error" body={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  track: { flexDirection: 'row', borderRadius: 16, backgroundColor: palette.surface, paddingVertical: 3 },
  arrows: { position: 'absolute', left: '50%', marginLeft: -14, top: '50%', marginTop: -14, zIndex: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
  thumb: { position: 'absolute', top: 3, bottom: 3, left: 0, width: '50%', borderRadius: 13, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentMid },
  segment: { flex: 1, minHeight: 44, paddingHorizontal: 14, paddingVertical: 4, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 26, height: 26, borderRadius: 9, backgroundColor: palette.well, alignItems: 'center', justifyContent: 'center' },
  activeBadge: { backgroundColor: palette.accent },
  label: { flexShrink: 1, color: palette.muted, fontWeight: '600' },
  selected: { color: palette.accentDark, fontWeight: '800' },
  pressed: { opacity: 0.7 },
});
