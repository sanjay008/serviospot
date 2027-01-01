import { type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { market } from '@/components/MarketDesign';
import { palette, radius } from '@/flow2/constants/theme';
import { useUiText } from '@/localization/useUiText';
import { Card } from './Card';
import { Icon } from './Icon';

export function OnboardingSheet({
  visible, onClose, onBack, children, scrollRef, animationType = 'fade',
}: {
  visible: boolean;
  animationType?: 'fade' | 'slide';
  onClose: () => void;
  onBack?: () => void;
  children: ReactNode;
  scrollRef?: RefObject<ScrollView | null>;
}) {
  const ui = useUiText();
  const goBack = onBack ?? onClose;
  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={goBack}>
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.backdrop}>
          <Pressable accessibilityRole="button" onPress={goBack} style={styles.backdropPress} />
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}>
            <Card style={[styles.sheet, market.dialog]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ui('Back')}
                onPress={goBack}
                style={styles.backButton}>
                <Icon name="back" size={18} color={palette.accentDark} />
              </Pressable>
              {children}
            </Card>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: palette.overlay },
  backdropPress: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 420, gap: 16 },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accentSoft,
    alignSelf: 'flex-start',
  },
});
