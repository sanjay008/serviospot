import { useUnreadChatCount } from '@/hooks/use-unread-chats';
import { type ComponentProps, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { MotionPressable } from '@/components/MotionPressable';
import { palette, radius } from '@/constants/theme';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { useType } from '@/hooks/use-type';
import { FloatingBarHeight, barHeight, useTabBarStyle } from '@/hooks/use-tab-bar-style';

type Options = Exclude<NonNullable<ComponentProps<typeof Tabs>['screenOptions']>, (...args: never[]) => unknown>;

function BarBackground({ side }: { side: number }) {
  const [width, setWidth] = useState(0);
  const mid = width / 2;
  // Keep the circular cutout at a fixed radius as the side sections grow.
  const shape = `M 20 28 H ${mid - 46}
    C ${mid - 29} 28 ${mid - 34} 60 ${mid} 60
    S ${mid + 29} 28 ${mid + 46} 28
    H ${width - 20} Q ${width - 1} 28 ${width - 1} 48
    V 66 Q ${width - 1} 86 ${width - 20} 86
    H 20 Q 1 86 1 66 V 48 Q 1 28 20 28 Z`;

  return (
    <View style={{ marginHorizontal: side }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width + 14} height={barHeight + 9} style={{ marginLeft: -7 }}>
          {[14, 10, 6, 3].map((spread, index) => (
            <Path
              key={spread}
              d={shape}
              transform="translate(7 2)"
              fill={palette.ink}
              stroke={palette.ink}
              strokeWidth={spread}
              opacity={0.014 + index * 0.008}
            />
          ))}
          <Path d={shape} transform="translate(7 0)" fill={palette.surface} />
        </Svg>
      )}
    </View>
  );
}

export function FloatingTabScreen({ children }: { children: React.ReactNode }) {
  const { height } = useTabBarStyle();
  return <FloatingBarHeight.Provider value={height}>{children}</FloatingBarHeight.Provider>;
}

export function useFloatingTabs(): Options {
  const tabBarStyle = useTabBarStyle();
  const reduceMotion = useReducedMotion();
  return {
    headerShown: false,
    animation: reduceMotion ? 'none' : 'fade',
    tabBarHideOnKeyboard: true,
    tabBarShowLabel: false,
    tabBarStyle,
    tabBarBackground: () => <BarBackground side={tabBarStyle.paddingHorizontal} />,
  };
}

function TabGlyph({ icon, selected, center, unread }: { unread: number; icon: IconName; selected: boolean; center: boolean }) {
  const motion = useAnimatedStyle(() => ({
    transform: [{ scale: withTiming(selected ? 1.08 : 1, { duration: 185 }) }],
  }));

  return (
    <Animated.View style={[styles.glyph, center && styles.circle, center && selected && styles.activeCircle, motion]}>
      <Icon name={icon} size={center ? 27 : 24} color={center ? palette.white : selected ? palette.accent : palette.mutedSoft} />
      {unread > 0 && (
        <View style={styles.badge}>
          <Text maxFontSizeMultiplier={1.1} style={styles.count}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      )}
    </Animated.View>
  );
}

function TabLabel({ label, active }: { label: string; active: boolean }) {
  const type = useType();
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      style={[styles.label, { fontSize: type.tab }, active && styles.activeLabel]}>
      {label}
    </Text>
  );
}

export function useChatTab(title: string, action?: (navigate: () => void) => void) {
  const unread = useUnreadChatCount();
  return floatingTab(title, 'chat', action, title, false, unread);
}

export function floatingTab(title: string, icon: IconName, action?: (navigate: () => void) => void, label = title, raised?: boolean, unread = 0): Options {
  const center = raised ?? (icon === 'plus' || icon === 'box');
  return {
    title,
    tabBarButton: props => (
      <MotionPressable
        accessibilityRole={icon === 'plus' ? 'button' : 'tab'}
        accessibilityLabel={unread ? `${title}, ${unread}` : title}
        accessibilityState={{ selected: props['aria-selected'] }}
        testID={props.testID}
        style={[styles.button, center ? styles.raised : styles.side]}
        onLongPress={props.onLongPress}
        onPress={event => {
          const navigate = () => props.onPress?.(event);
          if (action) action(navigate);
          else navigate();
        }}>
        <TabGlyph unread={unread} icon={icon} selected={!!props['aria-selected']} center={center} />
        <TabLabel label={label} active={!!props['aria-selected'] || icon === 'plus'} />
      </MotionPressable>
    ),
  };
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', height: barHeight },
  side: { paddingTop: 33 },
  raised: { paddingTop: 2 },
  badge: { position: 'absolute', top: -5, right: -1, minWidth: 19, height: 19, paddingHorizontal: 3, borderRadius: radius.md, borderWidth: 1.5, borderColor: palette.surface, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center' },
  count: { color: palette.white, fontSize: 10, lineHeight: 13, fontWeight: '800', includeFontPadding: false },
  glyph: { width: 44, height: 30, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 52, height: 52, borderRadius: radius.full, backgroundColor: palette.accent },
  activeCircle: { backgroundColor: palette.accentDark },
  label: { position: 'absolute', bottom: 7, width: '100%', textAlign: 'center', lineHeight: 15, fontWeight: '600', color: palette.muted },
  activeLabel: { color: palette.accent, fontWeight: '700' },
});
