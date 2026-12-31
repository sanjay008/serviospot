import { recordOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { flagTrue } from '@/payments/planFeatures';

export type PlanChangeAction = 'trial' | 'start' | 'upgrade' | 'downgrade' | 'cancel' | 'resume' | 'free' | 'none' | '';

export type PlanChange = {
  action: PlanChangeAction;
  chargeNowCents: number | null;
  startsAt: string;
  nextPaymentAt: string;
  trialUntil: string;
  bonusDays: number | null;
  bonusWeeks: number | null;
  checkoutRequired: boolean;
};

export type NamedPlan = { code: string; name: string; priceCents: number | null; startsAt: string };

export type VendorSubscription = {
  planCode: string;
  planName: string;
  priceCents: number | null;
  billingInterval: string;
  status: string;
  autoRenew: boolean;
  startedAt: string;
  periodStart: string;
  periodEnd: string;
  nextPaymentAt: string;
  nextPaymentCents: number | null;
  endsAt: string;
  trialEndsAt: string;
  bonusDays: number | null;
  pendingPlan: NamedPlan | null;
  upgradePlan: NamedPlan | null;
  canUpgrade: boolean;
  canChange: boolean;
  canCancel: boolean;
  canResume: boolean;
};

export type UpgradeInfo = {
  required: boolean;
  message: string;
  feature: string;
  currentPlan: NamedPlan | null;
  upgradePlan: NamedPlan | null;
  upgradePlanPresent: boolean;
};

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : typeof value === 'number' ? String(value) : '';
}

export function dayValue(value: string) {
  const raw = value.trim();
  const iso = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const dotted = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dotted) return `${dotted[3]}-${dotted[2].padStart(2, '0')}-${dotted[1].padStart(2, '0')}`;
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const date = new Date(parsed);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  return '';
}

export function trialOpen(until: string, today = new Date()) {
  const iso = dayValue(until);
  if (!iso) return false;
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return iso >= stamp;
}

export function trialUntilOf(...payloads: unknown[]) {
  for (const payload of payloads) {
    const root = recordOf(payload);
    if (!root) continue;
    const change = recordOf(root, 'change');
    const plan = recordOf(root, 'plan');
    const found = text(change?.trial_until)
      || text(root.trial_until)
      || text(root.trial_ends_at)
      || text(root.free_until)
      || text(root.free_until_date)
      || text(plan?.trial_until)
      || text(plan?.trial_ends_at);
    if (found) return found;
  }
  return '';
}

export function withPlanTrial(change: PlanChange, ...payloads: unknown[]): PlanChange {
  const trialUntil = change.trialUntil || trialUntilOf(...payloads);
  return trialUntil && trialUntil !== change.trialUntil ? { ...change, trialUntil } : change;
}

export function payNowCents(change: PlanChange) {
  const until = change.trialUntil || (change.action === 'trial' ? change.nextPaymentAt : '');
  if (trialOpen(until) || change.action === 'trial' && trialOpen(change.nextPaymentAt)) return 0;
  return change.chargeNowCents;
}

function cents(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function namedPlan(value: unknown): NamedPlan | null {
  const row = recordOf(value);
  if (!row) return null;
  const code = text(row.code ?? row.plan ?? row.plan_code).toLowerCase();
  const name = text(row.name ?? row.plan_name) || code;
  if (!code && !name) return null;
  return { code, name, priceCents: cents(row.price_cents), startsAt: text(row.starts_at) };
}

export function formatDay(value: string, locale = 'en-GB') {
  if (!value) return '';
  const iso = dayValue(value) || value.slice(0, 10);
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function dateLocale(lang: string) {
  if (lang === 'nl') return 'nl-NL';
  if (lang === 'ar') return 'ar';
  return 'en-GB';
}

export function euroLabel(value: number | null | undefined, lang = 'en') {
  const cents = value == null || !Number.isFinite(value) ? 0 : value;
  const amount = (cents / 100).toFixed(2);
  return lang === 'nl' || lang === 'ar' ? `€${amount.replace('.', ',')}` : `€${amount}`;
}

export function euroFromCents(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '';
  return `€${(value / 100).toFixed(2)}`;
}

export function planChangeOf(row: unknown): PlanChange {
  const root = recordOf(row) ?? {};
  const change = recordOf(root, 'change') ?? root;
  const action = text(change.action).toLowerCase() as PlanChangeAction;
  return {
    action: ['trial', 'start', 'upgrade', 'downgrade', 'cancel', 'resume', 'free', 'none'].includes(action) ? action : '',
    chargeNowCents: cents(change.charge_now_cents),
    startsAt: text(change.starts_at),
    nextPaymentAt: text(change.next_payment_at),
    trialUntil: text(change.trial_until) || trialUntilOf(root),
    bonusDays: cents(change.bonus_days),
    bonusWeeks: cents(change.bonus_weeks),
    checkoutRequired: flagTrue(change.checkout_required),
  };
}

export function changeConfirmMessage(action: PlanChangeAction, change: PlanChange, planName: string) {
  if (action === 'trial') return `Approve your subscription and pay ${euroFromCents(change.chargeNowCents) || '€0.00'} until ${formatDay(change.trialUntil || change.nextPaymentAt) || change.trialUntil || change.nextPaymentAt}.`;
  if (action === 'start') return `Pay ${euroFromCents(change.chargeNowCents) || 'now'} now. Next payment on ${formatDay(change.nextPaymentAt) || change.nextPaymentAt}.`;
  if (action === 'upgrade') {
    const bonus = change.bonusDays != null ? ` ${change.bonusDays} bonus days from your current plan.` : '';
    return `Pay ${euroFromCents(change.chargeNowCents) || 'now'} now. Next payment on ${formatDay(change.nextPaymentAt) || change.nextPaymentAt}.${bonus}`;
  }
  if (action === 'downgrade') return `${planName} starts on ${formatDay(change.startsAt) || change.startsAt}.`;
  if (action === 'cancel') return `Your plan stays active until ${formatDay(change.startsAt) || change.startsAt}.`;
  if (action === 'free') return 'Switch to the Free plan.';
  if (action === 'resume') return 'Resume this subscription.';
  return `Change to ${planName}.`;
}

export function upgradeConfirmCopy({
  action,
  change,
  fromPlan,
  toPlan,
  lang,
  t,
}: {
  action: PlanChangeAction;
  change: PlanChange;
  fromPlan: string;
  toPlan: string;
  lang: string;
  t: (text: string, values?: Record<string, string | number>) => string;
}) {
  const locale = dateLocale(lang);
  const until = formatDay(change.trialUntil || change.nextPaymentAt || change.startsAt, locale)
    || change.trialUntil || change.nextPaymentAt || change.startsAt;
  const amount = euroLabel(change.chargeNowCents, lang);
  const lines = [t('Upgrade from {from} to {to} until {date}.', { from: fromPlan, to: toPlan, date: until })];
  if (action === 'trial' || action === 'start' || action === 'upgrade' || !action) {
    lines.push(t('Approve your subscription and pay {amount} until {date}.', { amount, date: until }));
  } else {
    lines.push(t(changeConfirmMessage(action, change, toPlan)));
  }
  lines.push(t('You can cancel at any time.'));
  return lines;
}

export function subscriptionOf(...payloads: unknown[]): VendorSubscription | null {
  for (const payload of payloads) {
    const root = recordOf(payload);
    const nested = recordOf(root, 'subscription')
      ?? recordOf(recordOf(root, 'profile'), 'subscription')
      ?? recordOf(recordOf(root, 'dashboard'), 'subscription')
      ?? (root && ('plan_code' in root || 'plan_name' in root || 'status' in root) ? root : null);
    if (!nested) continue;
    return {
      planCode: text(nested.plan_code ?? nested.plan).toLowerCase(),
      planName: text(nested.plan_name ?? nested.name),
      priceCents: cents(nested.price_cents),
      billingInterval: text(nested.billing_interval) || '4 weeks',
      status: text(nested.status).toLowerCase(),
      autoRenew: flagTrue(nested.auto_renew),
      startedAt: text(nested.started_at),
      periodStart: text(nested.period_start),
      periodEnd: text(nested.period_end),
      nextPaymentAt: text(nested.next_payment_at),
      nextPaymentCents: cents(nested.next_payment_cents),
      endsAt: text(nested.ends_at),
      trialEndsAt: text(nested.trial_ends_at),
      bonusDays: cents(nested.bonus_days),
      pendingPlan: namedPlan(nested.pending_plan),
      upgradePlan: namedPlan(nested.upgrade_plan),
      canUpgrade: flagTrue(nested.can_upgrade),
      canChange: flagTrue(nested.can_change) || nested.can_change === undefined,
      canCancel: flagTrue(nested.can_cancel),
      canResume: flagTrue(nested.can_resume),
    };
  }
  return null;
}

function walkUpgrade(value: unknown, depth = 0): ApiRecord | null {
  if (depth > 4 || !value || typeof value !== 'object') return null;
  const record = value as ApiRecord;
  if (flagTrue(record.upgrade_required) || flagTrue(record.upgradeRequired) || 'upgrade_plan' in record) return record;
  return walkUpgrade(record.data, depth + 1) ?? walkUpgrade(record.payload, depth + 1) ?? walkUpgrade(record.error, depth + 1);
}

export function upgradeInfoOf(value: unknown): UpgradeInfo {
  const record = walkUpgrade(value);
  if (!record) return { required: false, message: '', feature: '', currentPlan: null, upgradePlan: null, upgradePlanPresent: false };
  return {
    required: flagTrue(record.upgrade_required) || flagTrue(record.upgradeRequired),
    message: text(record.message),
    feature: text(record.feature),
    currentPlan: namedPlan(record.current_plan),
    upgradePlan: namedPlan(record.upgrade_plan),
    upgradePlanPresent: Object.prototype.hasOwnProperty.call(record, 'upgrade_plan'),
  };
}

export function refundedCentsOf(value: unknown) {
  const root = recordOf(value);
  return cents(root?.refunded_cents) ?? cents(recordOf(root, 'data')?.refunded_cents) ?? 0;
}
