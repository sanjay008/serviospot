import { rowsOf, recordOf } from '@/api/mappers';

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
      ? row.features.map(String).filter(Boolean)
      : typeof row?.features === 'string'
        ? row.features.split(/\n|,|;/).map((item) => item.trim()).filter(Boolean)
        : [];
    return {
      code,
      centsValue,
      name: typeof row?.name === 'string' && row.name.trim() ? row.name.trim() : code[0].toUpperCase() + code.slice(1),
      price: code === 'free' && (!Number.isFinite(centsValue) || centsValue <= 0)
        ? tx('Free')
        : Number.isFinite(centsValue) && centsValue > 0
          ? `€${(centsValue / 100).toFixed(2)} / ${tx('month')}`
          : '',
      summary: typeof row?.summary === 'string' ? row.summary : typeof row?.description === 'string' ? row.description : '',
      features,
      trialLabel: textOf(row, 'trial_label', 'free_until_label', 'promo_label', 'promo', 'badge'),
      trialUntil: textOf(row, 'free_until', 'trial_until', 'trial_ends_at', 'trial_end', 'free_until_date'),
    };
  });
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
