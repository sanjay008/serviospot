import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

export type AccountMode = 'customer' | 'vendor';

export function AccountModeControl({ value, onChange, customerLabel, providerLabel, loadingRole }: {
  value: AccountMode;
  onChange: (mode: AccountMode) => void;
  customerLabel: string;
  providerLabel: string;
  loadingRole?: AccountMode | null;
}) {
  const type = useType();
  const [trackWidth, setTrackWidth] = useState(0);
  const [indicator] = useState(() => new Animated.Value(value === 'vendor' ? 1 : 0));

  useEffect(() => {
    const animation = Animated.spring(indicator, { toValue: value === 'vendor' ? 1 : 0, useNativeDriver: false, damping: 18, stiffness: 180, mass: 0.8 });
    animation.start();
    return () => animation.stop();
  }, [indicator, value]);

  return (
    <View onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)} style={styles.track}>
      <Animated.View pointerEvents="none" style={[styles.thumb, { width: Math.max(0, (trackWidth - 8) / 2), transform: [{ translateX: indicator.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max((trackWidth - 8) / 2, 0)] }) }] }]} />
      <Segment mode="customer" label={customerLabel} selected={value === 'customer'} loading={loadingRole === 'customer'} fontSize={type.secondary} onPress={() => onChange('customer')} />
      <Segment mode="vendor" label={providerLabel} selected={value === 'vendor'} loading={loadingRole === 'vendor'} fontSize={type.secondary} onPress={() => onChange('vendor')} />
    </View>
  );
}

function Segment({ mode, label, selected, loading, fontSize, onPress }: { mode: AccountMode; label: string; selected: boolean; loading: boolean; fontSize: number; onPress: () => void }) {
  const icon = mode === 'customer' ? 'person' : 'store';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, busy: loading }} onPress={onPress} style={styles.segment}>
      <View style={styles.segmentInner}>
        {loading ? <ActivityIndicator size="small" color={selected ? palette.white : palette.muted} /> : <Icon name={icon} color={selected ? palette.white : palette.inkSecondary} size={17} />}
        <Text numberOfLines={1} style={[styles.segmentLabel, { fontSize }, selected && styles.segmentLabelSelected]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', position: 'relative', padding: 4, borderRadius: radius.full, backgroundColor: palette.well },
  thumb: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: radius.full, backgroundColor: palette.accent },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, zIndex: 1 },
  segmentInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  segmentLabel: { flexShrink: 1, color: palette.inkSecondary, fontWeight: '700' },
  segmentLabelSelected: { color: palette.white, fontWeight: '800' },
});
