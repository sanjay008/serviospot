import { Tabs, router } from 'expo-router';

import { FloatingTabScreen, floatingTab, useChatTab, useFloatingTabs } from '@/components/FloatingTabs';
import { useApp } from '@/flow2/state/app';
import { useLoginGate } from '@/hooks/use-login-gate';

export default function CustomerTabsLayout() {
  const { resetDraft, t } = useApp();
  const { requireLogin, gate } = useLoginGate();
  const tx = (en: string) => t({ en, nl: en });
  const options = useFloatingTabs();
  const chatTab = useChatTab(tx('Chat'), go => requireLogin('/customer/chat', go));
  const createRequest = () => requireLogin('/customer/request', () => {
    resetDraft();
    router.push({ pathname: '/customer/request', params: { fresh: String(Date.now()) } });
  });

  return (
    <>
      <Tabs screenOptions={options} screenLayout={FloatingTabScreen}>
        <Tabs.Screen name="index" options={floatingTab(tx('Home'), 'home')} />
        <Tabs.Screen name="requests" options={floatingTab(tx('Requests'), 'inbox', go => requireLogin('/customer/requests', go))} />
        <Tabs.Screen name="new-request" options={floatingTab(tx('Start a new request'), 'plus', createRequest, tx('New'))} />
        <Tabs.Screen name="chat" options={chatTab} />
        <Tabs.Screen name="packages" options={floatingTab(tx('Packages'), 'box', undefined, tx('Packages'), false)} />
      </Tabs>
      {gate}
    </>
  );
}
