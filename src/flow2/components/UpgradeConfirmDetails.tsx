import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { dateLocale, euroLabel, formatDay, payNowCents, trialOpen, type PlanChange, type PlanChangeAction } from '@/payments/subscription';

export function UpgradeConfirmDetails({
  action,
  change,
  fromPlan,
  toPlan,
  lang,
}: {
  action: PlanChangeAction;
  change: PlanChange;
  fromPlan: string;
  toPlan: string;
  lang: string;
}) {
  const ui = useUiText();
  const type = useType();
  const locale = dateLocale(lang);
  const offerUntil = change.trialUntil || (action === 'trial' ? change.nextPaymentAt : '');
  const offerOpen = trialOpen(offerUntil);
  const untilRaw = offerOpen ? offerUntil : (change.nextPaymentAt || change.startsAt || change.trialUntil);
  const until = formatDay(untilRaw, locale) || untilRaw;
  const amount = euroLabel(payNowCents(change), lang);
  const dateLabel = action === 'downgrade' || action === 'cancel'
    ? ui('Starts on')
    : offerOpen
      ? ui('Free until')
      : ui('Next payment');
  const showPay = offerOpen || action === 'trial' || action === 'start' || action === 'upgrade' || !action;

  return (
    <View style={styles.wrap}>
      <View style={styles.planRow}>
        <View style={styles.fromChip}>
          <Text style={[styles.fromText, { fontSize: type.caption }]}>{fromPlan}</Text>
        </View>
        <Icon name="chevron" color={palette.accentDark} size={16} />
        <View style={styles.toChip}>
          <Text style={[styles.toText, { fontSize: type.secondary }]}>{toPlan}</Text>
        </View>
      </View>
      {until ? (
        <View style={styles.dateCard}>
          <Text style={[styles.dateLabel, { fontSize: type.caption }]}>{dateLabel}</Text>
          <Text style={[styles.dateValue, { fontSize: type.sectionTitle, lineHeight: leading(type.sectionTitle, 4) }]}>{until}</Text>
        </View>
      ) : null}
      {showPay ? (
        <View style={styles.amountCard}>
          <Text style={[styles.amountLabel, { fontSize: type.caption }]}>{ui('Pay now')}</Text>
          <Text style={[styles.amountValue, { fontSize: type.cardTitle, lineHeight: leading(type.cardTitle, 4) }]}>{amount}</Text>
        </View>
      ) : null}
      <Text style={[styles.cancel, { fontSize: type.small, lineHeight: leading(type.small, 5) }]}>{ui('You can cancel at any time.')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  fromChip: {
    backgroundColor: palette.well,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  fromText: { color: palette.inkSecondary, fontWeight: '700' },
  toChip: {
    backgroundColor: palette.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: palette.accentMid,
  },
  toText: { color: palette.accentDark, fontWeight: '800' },
  dateCard: {
    backgroundColor: palette.goldSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  dateLabel: { color: palette.warning, fontWeight: '700' },
  dateValue: { color: palette.ink, fontWeight: '800' },
  amountCard: {
    backgroundColor: palette.accentSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.accentMid,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  amountLabel: { color: palette.accentDark, fontWeight: '700' },
  amountValue: { color: palette.accentDark, fontWeight: '800' },
  cancel: { color: palette.muted, fontWeight: '500' },
});
