import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

export function MotionPressable({ style, onPressIn, onPressOut, ...props }: Props) {
  const progress = useSharedValue(0);
  const feedback = useAnimatedStyle(() => ({
    opacity: 1 - progress.value * 0.12,
    transform: [{ scale: 1 - progress.value * 0.035 }],
  }));

  return (
    <AnimatedPressable
      {...props}
      style={[style, feedback]}
      onPressIn={(event) => {
        progress.value = withTiming(1, { duration: 85 });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        progress.value = withTiming(0, { duration: 160 });
        onPressOut?.(event);
      }}
    />
  );
}
