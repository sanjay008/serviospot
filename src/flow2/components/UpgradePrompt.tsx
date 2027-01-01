import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useChangeSubscriptionMutation, useGetMolliePaymentMutation, useGetPlansQuery, useGetSubscriptionQuery } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Icon } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { UpgradeConfirmDetails } from '@/flow2/components/UpgradeConfirmDetails';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { applyPlanChange, previewPlanChange } from '@/payments/changePlan';
import { planCards } from '@/payments/planCards';
import { subscriptionOf, upgradeInfoOf, withPlanTrial, type PlanChange, type PlanChangeAction } from '@/payments/subscription';
import { leading, useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { useApp } from '@/flow2/state/app';
import { router } from 'expo-router';

export type UpgradePromptItem = { title: string; body: string };

export function UpgradePrompt({
  title,
  body,
  source,
  items,
  modalOnly = false,
  visible: visibleProp,
  onClose,
}: {
  title: string;
  body: string;
  source?: unknown;
  items?: UpgradePromptItem[];
  modalOnly?: boolean;
  visible?: boolean;
  onClose?: () => void;
}) {
  const ui = useUiText();
  const { lang } = useApp();
  const type = useType();
  const info = upgradeInfoOf(source);
  const hideUpgrade = info.upgradePlanPresent && !info.upgradePlan;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<{ action: PlanChangeAction; change: PlanChange } | null>(null);
  const visible = modalOnly ? !!visibleProp : open;
  const close = () => {
    setOpen(false);
    setPreview(null);
    onClose?.();
  };
  const [changeSubscription] = useChangeSubscriptionMutation();
  const [verify] = useGetMolliePaymentMutation();
  const subscription = useGetSubscriptionQuery();
  const plans = useGetPlansQuery();
  const current = subscriptionOf(subscription.data, source);
  const offerPlan = planCards(plans.data, (key) => key).find((plan) => plan.code === (info.upgradePlan?.code || current?.upgradePlan?.code || 'gold'));
  const message = info.message || body;
  const planName = info.upgradePlan?.name || current?.upgradePlan?.name || title;
  const fromPlan = info.currentPlan?.name || current?.planName || ui('Free');
  const rows = items?.filter((item) => item.title || item.body) ?? [];
  const intro = rows.length ? (info.message || body) : message;

  const startUpgrade = async () => {
    const code = info.upgradePlan?.code || current?.upgradePlan?.code;
    if (!code) {
      router.push('/vendor/plans');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next = await previewPlanChange(code, (payload) => changeSubscription(payload).unwrap());
      const latestPlans = plans.data ?? (await plans.refetch()).data;
      const latestOffer = planCards(latestPlans, (key) => key).find((plan) => plan.code === code);
      const change = withPlanTrial(next.change, next.reply, { trial_until: latestOffer?.trialUntil || latestOffer?.change.trialUntil || offerPlan?.trialUntil });
      setPreview({ action: change.action, change });
      setOpen(true);
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not start the upgrade. Try again.'));
      setOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const confirmUpgrade = async () => {
    const code = info.upgradePlan?.code || current?.upgradePlan?.code;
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
        setPreview(null);
        setOpen(false);
        onClose?.();
      }
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not start the upgrade. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const openUpgrade = () => {
    setOpen(true);
    setPreview(null);
    setError('');
    void startUpgrade();
  };

  const dialog = (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
          <View style={styles.dialog}>
            <Text style={[styles.dialogTitle, { fontSize: type.sectionTitle }]}>{ui('Upgrade to {plan}', { plan: planName })}</Text>
            {busy && !preview ? <Text style={[styles.dialogBody, { fontSize: type.secondary }]}>{ui('Loading upgrade details…')}</Text> : null}
            {preview ? <UpgradeConfirmDetails action={preview.action} change={preview.change} fromPlan={fromPlan} toPlan={planName} lang={lang} /> : null}
            {!preview && !busy ? <Text style={[styles.dialogBody, { fontSize: type.secondary }]}>{intro || message}</Text> : null}
            {error ? <Notice tone="error" body={error} /> : null}
            {!hideUpgrade ? (
              <Button
                label={ui(preview ? 'Confirm' : 'Upgrade')}
                loading={busy}
                disabled={busy}
                onPress={() => void (preview ? confirmUpgrade() : startUpgrade())}
              />
            ) : null}
            <Button label={ui('Close')} variant="secondary" onPress={close} />
          </View>
        </View>
      </Modal>
  );

  if (modalOnly) return dialog;

  return (
    <View style={styles.wrap}>
      <View style={styles.banner}>
        <View style={styles.iconWrap}>
          <Icon name="warning" color={palette.warning} size={16} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { fontSize: type.secondary, lineHeight: leading(type.secondary, 4) }]} numberOfLines={2}>{title}</Text>
          {intro ? <Text style={[styles.body, { fontSize: type.small, lineHeight: leading(type.small, 5) }]} numberOfLines={2}>{intro}</Text> : null}
        </View>
        {!hideUpgrade ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ui('Upgrade')}
            disabled={busy && !visible}
            onPress={openUpgrade}
            style={({ pressed }) => [styles.upgrade, pressed && styles.upgradePressed, busy && !visible && styles.upgradeBusy]}>
            {busy && !visible ? <ActivityIndicator color={palette.white} size="small" /> : (
              <Text style={[styles.upgradeLabel, { fontSize: type.caption, lineHeight: leading(type.caption, 3) }]}>{ui('Upgrade')}</Text>
            )}
          </Pressable>
        ) : null}
      </View>
      {notice ? <Notice tone="success" body={notice} /> : null}
      {dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.warningSoft,
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  title: { color: palette.ink, fontWeight: '700' },
  body: { color: palette.inkSecondary, fontWeight: '500' },
  upgrade: {
    minHeight: 34,
    minWidth: 78,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upgradePressed: { opacity: 0.84 },
  upgradeBusy: { opacity: 0.7 },
  upgradeLabel: { color: palette.white, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: palette.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: palette.surface, borderRadius: radius.xl, padding: 18, gap: 12 },
  dialogTitle: { color: palette.ink, fontWeight: '800' },
  dialogBody: { color: palette.inkSecondary, fontWeight: '500' },
});
