export function fieldErrorsOf(reply: unknown) {
  if (!reply || typeof reply !== 'object') return {};
  const record = reply as Record<string, unknown>;
  const nested = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data as Record<string, unknown> : undefined;
  const sources = [record, nested].flatMap((item) => [item?.errors, item?.field_errors, item?.validation_errors]);
  const errors: Record<string, string> = {};
  for (const source of sources) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [key, value] of Object.entries(source)) {
      const text = Array.isArray(value) ? value.find((item) => typeof item === 'string' && item.trim()) : value;
      if (typeof text === 'string' && text.trim()) errors[key] = text.trim();
    }
  }
  return errors;
}
