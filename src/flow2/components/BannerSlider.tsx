import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { BANNER_SIZE, type BannerSlide } from '@/flow2/data/banners';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';

const AUTO_MS = 4500;

export function BannerSlider({
  banners,
  size = BANNER_SIZE,
  onPressProvider,
}: {
  banners: BannerSlide[];
  size?: { width: number; height: number };
  onPressProvider: (providerId: string) => void;
}) {
  const { contentWidth, isTablet } = useResponsive();
  const [track, setTrack] = useState(contentWidth);
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<BannerSlide>>(null);
  const indexRef = useRef(0);
  const width = Math.max(1, track);
  const height = Math.min(Math.round(width * (size.height / size.width)), isTablet ? 280 : 420);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % banners.length;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      setIndex(next);
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [banners.length]);

  if (!banners.length) return null;

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.max(0, Math.min(banners.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
    setIndex(next);
  };

  return (
    <View
      style={styles.wrap}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next > 0 && next !== track) setTrack(next);
      }}
    >
      <FlatList
        ref={listRef}
        data={banners}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, itemIndex) => ({ length: width, offset: width * itemIndex, index: itemIndex })}
        onMomentumScrollEnd={settle}
        onScrollToIndexFailed={({ index: failed }) => {
          listRef.current?.scrollToOffset({ offset: failed * width, animated: true });
        }}
        renderItem={({ item }) => {
          const image = (
            <Image
              source={{ uri: item.image }}
              style={{ width, height }}
              contentFit="cover"
              accessibilityLabel={item.vendorName || 'Banner'}
            />
          );
          const providerId = item.providerId;
          if (!providerId) return <View style={{ width, height }}>{image}</View>;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.vendorName || 'Banner'}
              onPress={() => onPressProvider(providerId)}
              style={{ width, height }}
            >
              {image}
            </Pressable>
          );
        }}
      />
      {banners.length > 1 ? (
        <View style={styles.dots} pointerEvents="none">
          {banners.map((item, dot) => (
            <View key={item.id} style={[styles.dot, dot === index && styles.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: palette.well,
    marginBottom: spacing.sm,
  },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  dotOn: {
    width: 16,
    backgroundColor: palette.white,
  },
});
