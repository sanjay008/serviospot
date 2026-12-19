import { useApp } from '@/state/store';
import { router } from 'expo-router';
import { useEffect } from 'react';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

/** The initiating screen verifies payment with the backend. */
export default function MollieReturnScreen() {
  const { restored, session } = useApp();
  useEffect(() => {
    if (!restored) return;
    WebBrowser.maybeCompleteAuthSession();
    if (!session.hasProviderProfile) {
      if (router.canGoBack()) router.back();
      else router.replace('/vendor/onboarding');
      return;
    }
    router.replace('/vendor/(tabs)/more' as never);
  }, [restored, session.hasProviderProfile]);

  return null;
}
