import type { NotifyPrefs } from '@/data/types';

export function allowsPush(prefs: NotifyPrefs | undefined, data: Record<string, unknown>) {
  if (!prefs?.push) return false;
  const type = [data.type, data.notification_type, data.screen, data.ref_type, data.url, data.title, data.body]
    .filter((value) => typeof value === 'string').join(' ').toLowerCase();
  if (/message|conversation|chat/.test(type)) return prefs.messages;
  if (/review|rating/.test(type)) return prefs.reviews;
  if (/proposal|quotation|offer_received/.test(type)) return prefs.proposals;
  if (/request|lead|contact/.test(type)) return prefs.requests;
  return true;
}

export function allNotifications(enabled: boolean): NotifyPrefs {
  return { push: enabled, email: enabled, requests: enabled, messages: enabled, proposals: enabled, reviews: enabled };
}
