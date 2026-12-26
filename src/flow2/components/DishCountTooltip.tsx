import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { palette, radius, shadowSoft, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';

export type TooltipAnchor = { x: number; y: number; width: number; height: number };

export function DishCountTooltip({
  visible,
  body,
  anchor,
  onClose,
}: {
  visible: boolean;
  body: string;
  anchor: TooltipAnchor | null;
  onClose: () => void;
}) {
  const ui = useUiText();
  const type = useType();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [bubbleH, setBubbleH] = useState(0);
  const items = body.split(',').map((item) => item.trim()).filter(Boolean);
  const text = items.length ? items.join(', ') : body;

  if (!visible || !anchor) return null;

  const margin = 16;
  const bubbleW = Math.min(280, screenW - margin * 2);
  const left = Math.min(Math.max(margin, anchor.x), screenW - bubbleW - margin);
  const below = anchor.y + anchor.height + 8;
  const placeBelow = bubbleH === 0 || below + bubbleH <= screenH - margin;
  const top = placeBelow ? below : Math.max(margin, anchor.y - bubbleH - 8);
  const caretLeft = Math.min(Math.max(12, anchor.x + 18 - left), bubbleW - 24);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={ui('Close')} onPress={onClose} style={styles.backdrop} />
        <View
          onLayout={(event) => setBubbleH(event.nativeEvent.layout.height)}
          style={[styles.wrap, { top, left, width: bubbleW }]}>
          {placeBelow ? <View style={[styles.caretUp, { left: caretLeft }]} /> : null}
          <View style={styles.bubble}>
            <Text style={[styles.text, { fontSize: type.caption, lineHeight: leading(type.caption, 5) }]}>{text}</Text>
          </View>
          {placeBelow ? null : <View style={[styles.caretDown, { left: caretLeft }]} />}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill },
  wrap: { position: 'absolute' },
  bubble: {
    backgroundColor: palette.accent,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...shadowSoft,
  },
  caretUp: {
    position: 'absolute',
    top: -6,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: palette.accent,
    zIndex: 1,
  },
  caretDown: {
    position: 'absolute',
    bottom: -6,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: palette.accent,
  },
  text: { color: palette.white, fontWeight: '400' },
});
