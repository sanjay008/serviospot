import { rowsOf, recordOf } from '@/api/mappers';
import { dayValue, planChangeOf, trialOpen, type PlanChange } from '@/payments/subscription';

export function planCode(row: Record<string, unknown>) {
  return String(row.code ?? row.plan ?? row.id ?? '').trim().toLowerCase();
}

export function planPrice(row?: Record<string, unknown>) {
  return Number(row?.price_cents ?? row?.monthly_cents);
}

function textOf(row: Record<string, unknown> | undefined, ...keys: string[]) {
  if (!row) return '';
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function planCards(data: unknown, tx: (key: string) => string) {
  const planRows = rowsOf(data);
  return (['free', 'gold', 'platinum'] as const).map((code) => {
    const row = planRows.find((item) => planCode(item) === code);
    const centsValue = planPrice(row);
    const features = Array.isArray(row?.features)
      ? row.features.map((item) => typeof item === 'string' ? item : String(item ?? '')).filter((item) => item.length > 0)
      : typeof row?.features === 'string' && row.features.trim()
        ? [row.features]
        : [];
    return {
      code,
      centsValue,
      name: typeof row?.name === 'string' && row.name.trim() ? row.name.trim() : code[0].toUpperCase() + code.slice(1),
      price: code === 'free' && (!Number.isFinite(centsValue) || centsValue <= 0)
        ? tx('Free')
        : Number.isFinite(centsValue) && centsValue > 0
          ? `€${(centsValue / 100).toFixed(2)} / ${textOf(row, 'billing_interval') || '4 weeks'}`
          : '',
      summary: typeof row?.summary === 'string' ? row.summary : typeof row?.description === 'string' ? row.description : '',
      features,
      trialLabel: textOf(row, 'trial_label', 'free_until_label', 'offer_line', 'offer_label', 'promo_label', 'promo', 'badge', 'until_label'),
      trialUntil: textOf(row, 'trial_until', 'free_until', 'trial_ends_at', 'trial_end', 'free_until_date', 'offer_until'),
      billingInterval: textOf(row, 'billing_interval') || '4 weeks',
      change: planChangeOf(row),
    };
  });
}

export type PlanCardModel = ReturnType<typeof planCards>[number] & { change: PlanChange };

export function goldOfferOf(data: unknown) {
  const gold = planCards(data, (key) => key).find((plan) => plan.code === 'gold');
  const until = gold?.trialUntil || gold?.change.trialUntil || dayValue(gold?.trialLabel || '') || '';
  const label = gold?.trialLabel || '';
  return {
    gold,
    until,
    label,
    open: trialOpen(until) || (!until && !!label),
    priceCents: gold?.centsValue,
    interval: gold?.billingInterval || '4 weeks',
  };
}

export function subscriptionPlan(data: unknown) {
  if (typeof data === 'string') return knownPlan(data);
  const root = recordOf(data);
  const subscription = recordOf(root?.subscription);
  for (const record of [subscription, root]) {
    if (!record) continue;
    const nested = recordOf(record.plan);
    for (const value of [record.plan, record.plan_code, nested?.code, nested?.name, record.code, record.plan_name, record.name]) {
      const code = typeof value === 'string' && knownPlan(value);
      if (code) return code;
    }
  }
  return '';
}

function knownPlan(value?: string) {
  const code = value?.trim().toLowerCase();
  return code === 'free' || code === 'gold' || code === 'platinum' ? code : '';
}
