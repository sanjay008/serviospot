import { useEffect } from 'react';
import { TurboModuleRegistry } from 'react-native';
import { usePathname } from 'expo-router';

type AnalyticsModule = typeof import('@react-native-firebase/analytics');

let modulePromise: Promise<AnalyticsModule | null> | null = null;

function firebaseNativeReady() {
  return TurboModuleRegistry.get('NativeRNFBTurboApp') != null;
}

function loadAnalytics() {
  if (!firebaseNativeReady()) return Promise.resolve(null);
  modulePromise ??= import('@react-native-firebase/analytics').catch(() => null);
  return modulePromise;
}

async function withAnalytics(run: (analytics: AnalyticsModule, instance: ReturnType<AnalyticsModule['getAnalytics']>) => void) {
  const analytics = await loadAnalytics();
  if (!analytics) return;
  try {
    run(analytics, analytics.getAnalytics());
  } catch {
    // The native SDK is only present after a build that includes the Firebase config files.
  }
}

export function logScreen(pathname: string) {
  const screenName = pathname.replace(/^\//, '') || 'home';
  void withAnalytics((analytics, instance) => {
    void analytics.logScreenView(instance, { screen_name: screenName, screen_class: screenName });
  });
}

export function logAuth(kind: 'login' | 'sign_up', method: string) {
  void withAnalytics((analytics, instance) => {
    if (kind === 'sign_up') void analytics.logSignUp(instance, { method });
    else void analytics.logLogin(instance, { method });
  });
}

export function setAnalyticsUser(id: string | number | null | undefined) {
  if (id == null || id === '') return;
  void withAnalytics((analytics, instance) => {
    void analytics.setUserId(instance, String(id));
  });
}

export function logRequestSubmitted() {
  void withAnalytics((analytics, instance) => {
    analytics.logEvent(instance, 'submit_request', {});
  });
}

export function AnalyticsScreenTracker() {
  const pathname = usePathname();
  useEffect(() => {
    logScreen(pathname);
  }, [pathname]);
  return null;
}
