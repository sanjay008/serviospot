import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useChangeSubscriptionMutation, useGetMolliePaymentMutation, useGetSubscriptionQuery } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Notice } from '@/flow2/components/Notice';
import { palette } from '@/flow2/constants/theme';
import { applyPlanChange, previewPlanChange } from '@/payments/changePlan';
import { changeConfirmMessage, upgradeInfoOf } from '@/payments/subscription';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';

export function UpgradePrompt({ title, body, source }: { title: string; body: string; source?: unknown }) {
  const ui = useUiText();
  const type = useType();
  const info = upgradeInfoOf(source);
  const hideUpgrade = info.upgradePlanPresent && !info.upgradePlan;
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState('');
  const visible = open || (info.required && !closed);
  const [changeSubscription] = useChangeSubscriptionMutation();
  const [verify] = useGetMolliePaymentMutation();
  const subscription = useGetSubscriptionQuery();
  const message = info.message || body;
  const planName = info.upgradePlan?.name || title;

  const startUpgrade = async () => {
    const code = info.upgradePlan?.code;
    if (!code) {
      router.push('/vendor/plans');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const preview = await previewPlanChange(code, (payload) => changeSubscription(payload).unwrap());
      setConfirm(changeConfirmMessage(preview.change.action, preview.change, planName));
      setOpen(true);
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not start the upgrade. Try again.'));
      setOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const confirmUpgrade = async () => {
    const code = info.upgradePlan?.code;
    if (!code) return;
    setBusy(true);
    setError('');
    try {
      const result = await applyPlanChange(
        code,
        (payload) => changeSubscription(payload).unwrap(),
        (payload) => verify(payload).unwrap(),
      );
      void subscription.refetch();
      if (result.refundedCents > 0) setNotice(ui('The small approval amount has been refunded.'));
      if (result.status === 'failed') setError(ui('Payment was not completed.'));
      else if (result.status === 'pending') setError(ui('Payment is still pending.'));
      else {
        setConfirm('');
        setOpen(false);
        setClosed(true);
      }
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not start the upgrade. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Notice tone="warning" title={title} body={message} />
      {notice ? <Notice tone="success" body={notice} /> : null}
      {!hideUpgrade ? <Button label={ui('Upgrade')} loading={busy && !visible} onPress={() => { setClosed(false); setOpen(true); setConfirm(''); setError(''); }} /> : null}
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { setOpen(false); setClosed(true); }}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => { setOpen(false); setClosed(true); }} />
          <View style={styles.dialog}>
            <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{title}</Text>
            <Text style={[styles.body, { fontSize: type.secondary }]}>{confirm || message}</Text>
            {info.upgradePlan ? <Text style={[styles.body, { fontSize: type.small }]}>{info.upgradePlan.name}</Text> : null}
            {error ? <Notice tone="error" body={error} /> : null}
            {!hideUpgrade ? (
              <Button
                label={ui(confirm ? 'Confirm' : 'Upgrade')}
                loading={busy}
                onPress={() => void (confirm ? confirmUpgrade() : startUpgrade())}
              />
            ) : null}
            <Button label={ui('Close')} variant="secondary" onPress={() => { setOpen(false); setClosed(true); }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  backdrop: { flex: 1, backgroundColor: palette.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: palette.surface, borderRadius: 18, padding: 18, gap: 10 },
  title: { color: palette.ink, fontWeight: '700' },
  body: { color: palette.inkSecondary },
});
