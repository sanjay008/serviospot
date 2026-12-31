import { Tabs } from 'expo-router';

import { FloatingTabScreen, floatingTab, useFloatingTabs } from '@/components/FloatingTabs';
import { VendorLogoSync } from '@/flow2/components/VendorLogoSync';
import { useApp } from '@/flow2/state/app';

export default function VendorTabsLayout() {
  const { t } = useApp();
  const tx = (en: string) => t({ en, nl: en });
  const options = useFloatingTabs();

  return (
    <>
    <VendorLogoSync />
    <Tabs screenOptions={options} screenLayout={FloatingTabScreen}>
      <Tabs.Screen name="index" options={floatingTab(tx('Home'), 'home')} />
      <Tabs.Screen name="leads" options={floatingTab(tx('Requests'), 'inbox')} />
      <Tabs.Screen name="packages" options={floatingTab(tx('Packages'), 'box')} />
      <Tabs.Screen name="menu" options={{ href: null }} />
      <Tabs.Screen name="chat" options={floatingTab(tx('Chat'), 'chat')} />
      <Tabs.Screen name="more" options={floatingTab(tx('Profile'), 'person')} />
      <Tabs.Screen name="proposals" options={{ href: null }} />
    </Tabs>
    </>
  );
}
