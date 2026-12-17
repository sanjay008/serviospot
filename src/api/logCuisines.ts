export function logCuisines(stage: string, payload: unknown) {
  if (!__DEV__) return;

  const record = (value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  const root = record(payload);
  const data = record(root?.data) ?? root;
  const source = record(data?.onboarding) ?? record(data?.vendor_onboarding) ?? data;

  const describe = (key: string) => {
    const value = source?.[key];
    if (value === undefined) return { status: 'missing' };
    if (!Array.isArray(value)) return { status: 'expected array', value };
    return { count: value.length, values: value };
  };
  console.log(`[CUISINES] ${stage}\n${JSON.stringify({
    cuisines: describe('cuisines'),
    custom_cuisines: describe('custom_cuisines'),
  }, null, 2)}`);
}
