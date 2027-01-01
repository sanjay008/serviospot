import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { VendorGalleryImage } from '@/api/types';
import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { Icon } from './Icon';

const visibility = { itemVisiblePercentThreshold: 60 };

export function VendorGallery({ images, limit, outlined = false }: { images: VendorGalleryImage[]; limit?: number; outlined?: boolean }) {
  const ui = useUiText();
  const type = useType();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<number | null>(null);
  const onPageChange = useCallback(({ viewableItems }: { viewableItems: { index: number | null }[] }) => {
    const index = viewableItems[0]?.index;
    if (index != null) setSelected(previous => previous === null ? null : index);
  }, []);
  const current = Math.min(selected ?? 0, images.length - 1);
  const label = (index: number) => ui('Photo {index} of {count}', { index: index + 1, count: images.length });

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: type.sectionTitle }]}>{ui('Photo gallery')}</Text>
        <Text style={[styles.count, { fontSize: type.small }]}>{images.length}{limit ? '/' + limit : ''}</Text>
      </View>
      {images.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {images.map((image, index) => (
            <Pressable key={`${image.id}-${index}`} accessibilityRole="imagebutton" accessibilityLabel={label(index)}
              onPress={() => setSelected(index)} style={[styles.tile, outlined && styles.outlined]}>
              <Image source={{ uri: image.url }} contentFit="cover" style={StyleSheet.absoluteFill} />
            </Pressable>
          ))}
        </ScrollView>
      )}
      {selected !== null && images.length > 0 && (
        <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setSelected(null)}>
          <View style={styles.viewer}>
            <FlatList
              key={width}
              data={images}
              keyExtractor={(item, index) => `${item.id}-${index}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={current}
              initialNumToRender={2}
              windowSize={3}
              getItemLayout={(_, index) => ({ length: width, offset: index * width, index })}
              viewabilityConfig={visibility}
              onViewableItemsChanged={onPageChange}
              renderItem={({ item, index }) => (
                <Image source={{ uri: item.url }} contentFit="contain" accessibilityLabel={label(index)}
                  style={{ width, height: '100%' }} />
              )}
            />
            <View style={[styles.toolbar, { top: insets.top + 10 }]}>
              <Text accessibilityLiveRegion="polite" style={styles.position}>{current + 1} / {images.length}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={ui('Close')} onPress={() => setSelected(null)} style={styles.close}>
                <Icon name="close" color={palette.white} size={22} />
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, color: palette.ink, fontWeight: '800' },
  count: { color: palette.accentDark, backgroundColor: palette.accentSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.lg, fontWeight: '700' },
  strip: { gap: 10 },
  tile: { width: 108, aspectRatio: 9 / 16, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.well },
  outlined: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  viewer: { flex: 1, backgroundColor: '#000' },
  toolbar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  position: { color: palette.white, fontWeight: '700', fontSize: 15, backgroundColor: '#0009', borderRadius: radius.xl, paddingHorizontal: 14, paddingVertical: 8 },
  close: { width: 46, height: 46, borderRadius: radius.full, backgroundColor: '#0009', justifyContent: 'center', alignItems: 'center' },
});
