import type { Lang } from '@/flow2/data/types';
import catalog from '../../translations/bulk.en-nl-ar.json';

type Entry = { en: string; nl: string; ar?: string };

const phrases = catalog as Record<string, Entry>;

export function phrase(value: { nl: string; en: string; ar?: string } | string, lang: Lang) {
  const en = typeof value === 'string' ? value : value.en;
  const entry = phrases[en];
  if (lang === 'nl') {
    if (typeof value !== 'string' && value.nl && value.nl !== en) return value.nl;
    return entry?.nl || en;
  }
  if (lang === 'ar') return (typeof value !== 'string' && value.ar) || entry?.ar || en;
  return en;
}
