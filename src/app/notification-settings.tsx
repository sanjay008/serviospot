import { useUiText } from '@/localization/useUiText';
import { useState } from 'react';

import { Header } from '@/components/Header';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ListRow';
import { prepareNotifications } from '@/notifications/push';
import { useNotifySettingsSync } from '@/state/apiSync';
import { useApp } from '@/state/store';

export default function NotificationSettings() {
  const ui = useUiText();
  const { notify, setNotify } = useApp();
  useNotifySettingsSync();
  const [error, setError] = useState('');
  const updateAll = async (enabled: boolean) => {
    setError('');
    let permission: Awaited<ReturnType<typeof prepareNotifications>> | undefined;
    if (enabled) {
      try {
        permission = await prepareNotifications();
      } catch {
        permission = 'denied';
      }
    }
    const result = await setNotify({
      push: enabled,
      email: enabled,
      requests: enabled,
      messages: enabled,
      proposals: enabled,
      reviews: enabled,
    });
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    if (enabled && permission === 'denied') setError(ui('Notification permission is blocked. Allow notifications in your phone settings.'));
    else if (enabled && permission === 'unavailable') setError(ui('Notifications are unavailable on this device.'));
  };
  return (
    <Screen header={<Header title={ui('Notifications')} back />}>
      {error ? <Notice tone="error" body={error} /> : null}
      <Notice tone="info" body={ui('Push asks for the phone’s permission and shows an alert when a request, proposal or review happens in the app. Email still is not sent. Alerts from the server, while the app is closed, need Firebase on Android and an Apple push key on iOS.')} />
      <ToggleRow
        title={ui('Push notifications')}
        value={notify.push}
        onChange={(push) => { void updateAll(push); }}
      />
      <ToggleRow title={ui('Email for important updates')} value={notify.email} disabled={!notify.push} onChange={(email) => void setNotify({ email }).then((result) => setError(result.ok ? '' : result.reason))} />
      <ToggleRow title={ui('Requests and leads')} value={notify.requests} disabled={!notify.push} onChange={(requests) => void setNotify({ requests }).then((result) => setError(result.ok ? '' : result.reason))} />
      <ToggleRow title={ui('Messages')} value={notify.messages} disabled={!notify.push} onChange={(messages) => void setNotify({ messages }).then((result) => setError(result.ok ? '' : result.reason))} />
      <ToggleRow title={ui('Proposals')} value={notify.proposals} disabled={!notify.push} onChange={(proposals) => void setNotify({ proposals }).then((result) => setError(result.ok ? '' : result.reason))} />
      <ToggleRow title={ui('Reviews')} value={notify.reviews} disabled={!notify.push} onChange={(reviews) => void setNotify({ reviews }).then((result) => setError(result.ok ? '' : result.reason))} />
    </Screen>
  );
}
