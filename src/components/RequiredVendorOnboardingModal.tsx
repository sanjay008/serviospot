import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { router, useSegments } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/flow2/components/Button';
import { Icon } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { palette } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { useAccountSwitch } from '@/hooks/use-account-switch';
import { useApp } from '@/state/store';
import { useApp as useFlow } from '@/flow2/state/app';

export function RequiredVendorOnboardingModal() {
  const ui = useUiText();
  const { session, restored } = useApp();
  const { resetOnboarding } = useFlow();
  const type = useType();
  const insets = useSafeAreaInsets();
  const { switchAccount, pendingRole } = useAccountSwitch();
  const [error, setError] = useState('');
  const segments = useSegments();
  const onOnboarding = segments[0] === 'vendor' && segments[1] === 'onboarding';
  const visible = restored && session.signedIn && session.mode === 'provider' && !session.hasProviderProfile && !onOnboarding;

  const returnToCustomer = async () => {
    if (pendingRole) return;
    setError('');
    const result = await switchAccount('customer');
    if (result.ok) {
      router.replace(result.destination);
    } else {
      setError(result.message || ui('Could not switch account. Please try again.'));
      return;
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={[styles.overlay, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={[styles.card, market.dialog]}>
          <Pressable accessibilityRole="button" accessibilityLabel={ui('Close and switch to customer')} accessibilityState={{ disabled: !!pendingRole }} disabled={!!pendingRole} onPress={() => void returnToCustomer()} style={styles.closeButton}>
            <Icon name="close" color={palette.inkSecondary} size={18} />
          </Pressable>
          <Text style={[styles.title, { fontSize: type.prominentTitle }]}>{ui('Your profile is incomplete')}</Text>
          <Text style={[styles.body, { fontSize: type.body, lineHeight: leading(type.body, 7) }]}>{ui('Please continue your vendor onboarding to access your account.')}</Text>
          {error ? <Notice tone="error" body={error} /> : null}
          <Button label={ui('Continue to onboarding')} onPress={() => {
            resetOnboarding();
            router.replace({ pathname: '/vendor/onboarding', params: { fresh: '1' } });
          }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(20, 18, 36, 0.55)' },
  card: { width: '100%', maxWidth: 380, borderRadius: 20, padding: 22, paddingTop: 48, gap: 14, backgroundColor: palette.surface },
  closeButton: { position: 'absolute', top: 12, right: 12, zIndex: 1, width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.well },
  title: { color: palette.ink, fontWeight: '800', textAlign: 'center' },
  body: { color: palette.muted, textAlign: 'center' },
});
