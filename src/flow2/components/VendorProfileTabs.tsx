import { useRef, useState, type ReactElement } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { Icon } from './Icon';

export function VendorProfileTabs({ children }: { children: [ReactElement, ReactElement] }) {
  const ui = useUiText();
  const type = useType();
  const pager = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);
  const [heights, setHeights] = useState([0, 0]);
  const [offset] = useState(() => new Animated.Value(0));
  const tabs = [
    { title: ui('Business info'), icon: 'store' },
    { title: ui('Profile'), icon: 'person' },
  ] as const;
  const inputRange = [0, width || 1];
  const tabWidth = Math.max(0, width / 2 - 4);
  const translateX = offset.interpolate({ inputRange, outputRange: [0, tabWidth], extrapolate: 'clamp' });
  // Measure both pages at their natural height so expanded settings stay reachable.
  const height = heights.every(Boolean)
    ? offset.interpolate({ inputRange, outputRange: heights, extrapolate: 'clamp' })
    : undefined;

  return (
    <View style={styles.wrap} onLayout={({ nativeEvent }) => {
      const next = nativeEvent.layout.width;
      if (next === width) return;
      setWidth(next);
      offset.setValue(active * next);
      requestAnimationFrame(() => pager.current?.scrollTo({ x: active * next, animated: false }));
    }}>
      <View accessibilityRole="tablist" style={styles.track}>
        <Animated.View pointerEvents="none" style={[styles.indicator, { width: tabWidth, transform: [{ translateX }] }]} />
        {tabs.map(({ title, icon }, index) => (
          <Pressable key={icon} accessibilityRole="tab" accessibilityState={{ selected: active === index }}
            style={styles.tab} onPress={() => {
              setActive(index);
              pager.current?.scrollTo({ x: index * width, animated: true });
            }}>
            <Icon name={icon} size={17} color={active === index ? palette.accent : palette.muted} />
            <Text style={[styles.label, { fontSize: type.small }, active === index && styles.selected]}>{title}</Text>
          </Pressable>
        ))}
      </View>
      {width > 0 && (
        <Animated.View style={{ height, overflow: 'hidden' }}>
          <Animated.ScrollView ref={pager} horizontal pagingEnabled directionalLockEnabled
            showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never"
            style={styles.pager} contentContainerStyle={styles.pages} scrollEventThrottle={16}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: offset } } }], { useNativeDriver: false })}
            onMomentumScrollEnd={({ nativeEvent }) => setActive(nativeEvent.contentOffset.x >= width / 2 ? 1 : 0)}>
            {children.map((page, index) => (
              <View key={index} style={[styles.page, { width }]}
                accessibilityElementsHidden={active !== index}
                importantForAccessibility={active === index ? 'auto' : 'no-hide-descendants'}
                onLayout={({ nativeEvent }) => {
                  const measured = Math.ceil(nativeEvent.layout.height);
                  setHeights((current) => current[index] === measured ? current : current.map((h, i) => i === index ? measured : h));
                }}>
                {page}
              </View>
            ))}
          </Animated.ScrollView>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  track: { flexDirection: 'row', padding: 4, borderRadius: radius.lg, backgroundColor: palette.line },
  indicator: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: radius.md, backgroundColor: palette.surface },
  tab: { flex: 1, minHeight: 44, paddingVertical: 5, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { flexShrink: 1, textAlign: 'center', fontWeight: '600', color: palette.muted },
  selected: { color: palette.accentDark, fontWeight: '800' },
  pager: { flexGrow: 0, flexShrink: 0 },
  pages: { alignItems: 'flex-start' },
  page: { gap: 14 },
});
