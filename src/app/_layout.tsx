import { useReducedMotion } from 'react-native-reanimated';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnalyticsScreenTracker } from '@/analytics';
import { BrandSplash } from '@/components/BrandSplash';
import { FirstSetupGate } from '@/components/FirstSetup';
import { InAppUpdateChecker } from '@/components/InAppUpdateChecker';
import { NotificationSetup } from '@/components/NotificationSetup';
import { RequiredVendorOnboardingModal } from '@/components/RequiredVendorOnboardingModal';
import { palette } from '@/constants/theme';
import { waitForI18n } from '@/localization/i18n';
import { AppProvider, useApp } from '@/state/store';
import { AppOptionsProvider } from '@/flow2/data/appOptions';
import { AppProvider as Flow2Provider } from '@/flow2/state/app';
import { store } from '@/store';

SplashScreen.preventAutoHideAsync();

function BootGate({ children }: { children: ReactNode }) {
  const { restored } = useApp();
  const [intro, setIntro] = useState(true);

  const [languageReady, setLanguageReady] = useState(false);
  useEffect(() => {
    void waitForI18n().then(() => setLanguageReady(true));
  }, []);

  if (!restored || !languageReady) return null;
  if (intro) return <BrandSplash onReady={() => void SplashScreen.hideAsync()} onFinish={() => setIntro(false)} />;
  return children;
}

export default function RootLayout() {
  const reduceMotion = useReducedMotion();
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar style="dark" />
          <BootGate>
            <Flow2Provider>
              <AppOptionsProvider>
                <FirstSetupGate>
                  <AnalyticsScreenTracker />
                  <NotificationSetup>
                    <Stack screenOptions={{ animation: reduceMotion ? 'none' : 'slide_from_right', headerShown: false, contentStyle: { backgroundColor: palette.bg } }} />
                  </NotificationSetup>
                  <InAppUpdateChecker />
                  <RequiredVendorOnboardingModal />
                </FirstSetupGate>
              </AppOptionsProvider>
            </Flow2Provider>
          </BootGate>
        </AppProvider>
      </SafeAreaProvider>
    </Provider>
  );
}
