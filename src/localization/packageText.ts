/** getAppOptions may send a localized dictionary or the full multilingual catalog. */
export function packageText(catalog: unknown, lang: string, key: string, values?: Record<string, string | number>) {
  const entry = catalog && typeof catalog === 'object' ? (catalog as Record<string, unknown>)[key] : undefined;
  const candidate = entry && typeof entry === 'object' ? (entry as Record<string, unknown>)[lang] : entry;
  const text = typeof candidate === 'string' && candidate.trim() ? candidate : key;
  return values ? text.replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token)) : text;
}
