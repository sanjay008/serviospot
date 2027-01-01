import { handleOnboardingReturn } from '@/payments/onboardingReturn';
import { ActivityIndicator } from 'react-native';
import { useApp } from '@/state/store';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

/** The initiating screen verifies payment with the backend. */
export default function MollieReturnScreen() {
  const { restored, session } = useApp();
  const pending = useRef<Promise<boolean> | undefined>(undefined);
  useEffect(() => {
    if (!restored) return;
    WebBrowser.maybeCompleteAuthSession();
    pending.current ??= handleOnboardingReturn();
    const verification = pending.current;
    if (verification) {
      let mounted = true;
      void verification.then((paid) => {
        // On success the initiating screen completes onboarding and opens Home.
        if (!mounted || paid) return;
        if (router.canGoBack()) router.back();
        else router.replace('/vendor/onboarding');
      });
      return () => { mounted = false; };
    }
    if (!session.hasProviderProfile) {
      if (router.canGoBack()) router.back();
      else router.replace('/vendor/onboarding');
      return;
    }
    router.replace('/vendor/(tabs)/more' as never);
  }, [restored, session.hasProviderProfile]);

  return <ActivityIndicator style={{ flex: 1 }} />;
}
