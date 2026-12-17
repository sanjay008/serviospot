export type ProfileErrors = Record<string, string>;

const aliases = new Map([
  ['kvk', 'kvk_number'], ['vat', 'vat_number'], ['business_name', 'legal_name'],
  ['registered_name', 'legal_name'], ['message', 'body'], ['plan_code', 'plan'],
  ['fulfilments', 'fulfilment'], ['delivery_options', 'fulfilment'],
]);

export function profileErrors(
  errors: ProfileErrors,
  cuisines: string[],
  regions: { value: string; cuisines: { value: string }[] }[],
) {
  const result: ProfileErrors = {};
  for (const [path, message] of Object.entries(errors)) {
    const [base, index] = path.replace(/\[(\d+)\]/g, '.$1').split('.');
    let field = aliases.get(base) ?? base;
    if (base === 'cuisines' && index) {
      const region = regions.find((item) => item.cuisines.some(({ value }) => value === cuisines[Number(index)]));
      if (region) field = `cuisines.${region.value}`;
    }
    result[field] = [...new Set([result[field], message].filter(Boolean))].join('\n');
  }
  return result;
}

export function validateDelivery(
  enabled: Record<'delivery' | 'pickup' | 'onsite', boolean>,
  limits: Record<string, string>,
  radius: string,
  tx: (text: string) => string,
) {
  const errors: ProfileErrors = {};
  for (const [mode, active] of Object.entries(enabled)) {
    if (!active) continue;
    const min = Number(limits[`min_${mode}`]);
    const max = Number(limits[`max_${mode}`]);
    if (!Number.isSafeInteger(min) || min < 1) errors[`min_${mode}`] = tx('Enter at least 1 guest.');
    if (!Number.isSafeInteger(max) || max < 1) errors[`max_${mode}`] = tx('Enter at least 1 guest.');
    else if (max < min) errors[`max_${mode}`] = tx('Maximum guests must be at least the minimum.');
  }
  if (!Number.isFinite(Number(radius)) || Number(radius) < 1 || !radius.trim()) {
    errors.radius_km = tx('Enter a travel distance of at least 1 km.');
  }
  return errors;
}
