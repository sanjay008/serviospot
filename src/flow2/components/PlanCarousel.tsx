import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import type { PlanName } from '@/api/types';
import { PlanOfferCard, planTones } from '@/flow2/components/PlanOfferCard';
import { palette, radius } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { useResponsive } from '@/hooks/use-responsive';

type PlanCard = {
  code: PlanName;
  name: string;
  price: string;
  summary: string;
  features: string[];
  trial: string;
};

export function PlanCarousel({
  plans,
  selected,
  title,
  subtitle,
  terms,
  hint,
  selectLabel,
  selectedLabel,
  onSelect,
}: {
  plans: PlanCard[];
  selected: PlanName;
  title: string;
  subtitle: string;
  terms: string;
  hint: string;
  selectLabel: string;
  selectedLabel: string;
  onSelect: (code: PlanName) => void;
}) {
  const type = useType();
  const { width, gutter } = useResponsive();
  const scrollRef = useRef<Animated.ScrollView>(null);
  const [track, setTrack] = useState(width);
  const cardWidth = Math.round(track * 0.58);
  const gap = 12;
  const side = Math.max(0, (track - cardWidth) / 2);
  const interval = cardWidth + gap;
  const selectedIndex = Math.max(0, plans.findIndex((plan) => plan.code === selected));
  const selectedIndexRef = useRef(selectedIndex);
  const scrollX = useSharedValue(selectedIndex * interval);

  useEffect(() => {
    selectedIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ x: selectedIndexRef.current * interval, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [interval, track]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.max(0, Math.min(plans.length - 1, Math.round(event.nativeEvent.contentOffset.x / interval)));
    const plan = plans[index];
    if (plan && plan.code !== selected) onSelect(plan.code);
  };

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: type.sectionTitle, lineHeight: leading(type.sectionTitle, 5) }]}>{title}</Text>
        <Text style={[styles.subtitle, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{subtitle}</Text>
      </View>
      {terms ? (
        <View style={[styles.terms, { backgroundColor: planTones[selected].tint, borderStartColor: planTones[selected].header }]}>
          <Text accessibilityLiveRegion="polite" style={[styles.termsText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 5) }]}>
            {terms}
          </Text>
        </View>
      ) : null}
      <View style={[styles.wrap, { marginHorizontal: -gutter }]} onLayout={(event) => setTrack(event.nativeEvent.layout.width)}>
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          nestedScrollEnabled
          directionalLockEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          snapToOffsets={plans.map((_, index) => index * interval)}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={settle}
          contentContainerStyle={{ paddingHorizontal: side, gap, alignItems: 'center', paddingTop: 16, paddingBottom: 18 }}
        >
          {plans.map((plan, index) => (
            <PlanSlide key={plan.code} index={index} interval={interval} scrollX={scrollX} width={cardWidth}>
              <PlanOfferCard
                compact
                code={plan.code}
                name={plan.name}
                price={plan.price}
                summary={plan.summary}
                features={plan.features}
                trial={plan.trial}
                selected={selected === plan.code}
                focused={index === selectedIndex}
                selectLabel={selectLabel}
                selectedLabel={selectedLabel}
                onPress={() => {
                  onSelect(plan.code);
                  scrollRef.current?.scrollTo({ x: index * interval, animated: true });
                }}
              />
            </PlanSlide>
          ))}
        </Animated.ScrollView>
        <View style={styles.dots}>
          {plans.map((plan, index) => (
            <PlanDot key={plan.code} index={index} interval={interval} scrollX={scrollX} gold={plan.code === 'gold'} />
          ))}
        </View>
        <Text style={[styles.hint, { fontSize: type.caption }]}>{hint}</Text>
      </View>
    </View>
  );
}

function PlanSlide({
  index,
  interval,
  scrollX,
  width,
  children,
}: {
  index: number;
  interval: number;
  scrollX: SharedValue<number>;
  width: number;
  children: ReactNode;
}) {
  const motion = useAnimatedStyle(() => {
    const progress = (scrollX.value - index * interval) / interval;
    const distance = Math.abs(progress);
    return {
      zIndex: interpolate(distance, [0, 1], [3, 1], Extrapolation.CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.78], Extrapolation.CLAMP),
      transform: [
        { perspective: 900 },
        { translateY: interpolate(distance, [0, 1], [0, 10], Extrapolation.CLAMP) },
        { rotateY: `${interpolate(progress, [-1, 0, 1], [11, 0, -11], Extrapolation.CLAMP)}deg` },
        { scale: interpolate(distance, [0, 1], [1, 0.88], Extrapolation.CLAMP) },
      ],
    };
  });

  const veil = useAnimatedStyle(() => {
    const distance = Math.abs((scrollX.value - index * interval) / interval);
    return { opacity: interpolate(distance, [0, 1], [0, 0.22], Extrapolation.CLAMP) };
  });

  return (
    <Animated.View style={[{ width }, motion]}>
      {children}
      <Animated.View pointerEvents="none" style={[styles.veil, veil]} />
    </Animated.View>
  );
}

function PlanDot({
  index,
  interval,
  scrollX,
  gold,
}: {
  index: number;
  interval: number;
  scrollX: SharedValue<number>;
  gold: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * interval, index * interval, (index + 1) * interval];
    return {
      width: interpolate(scrollX.value, input, [7, 20, 7], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.4, 1, 0.4], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(scrollX.value, input, [palette.lineStrong, gold ? '#C4841D' : palette.accent, palette.lineStrong]),
    };
  });

  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  header: {
    gap: 4,
    paddingHorizontal: 2,
  },
  title: {
    color: palette.ink,
    fontWeight: '800',
    letterSpacing: -0.45,
  },
  subtitle: {
    color: palette.muted,
    fontWeight: '500',
  },
  terms: { borderStartWidth: 3, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  termsText: { color: palette.ink, fontWeight: '600' },
  wrap: {
    gap: 8,
    overflow: 'visible',
  },
  veil: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.xl,
    backgroundColor: 'rgba(246, 245, 239, 0.92)',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.lineStrong,
  },
  hint: {
    color: palette.muted,
    textAlign: 'center',
    fontWeight: '600',
  },
});
