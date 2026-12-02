import * as Application from 'expo-application';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Shows the native Google Play "Update available" popup (Android only).
 * Works only for builds installed from Google Play (internal/closed/open/production track),
 * never in Expo Go, dev builds or sideloaded APKs.
 *
 * Loaded only in release builds. The native module is not in the current debug APK,
 * and importing it at startup throws before the splash can be dismissed.
 */
export function InAppUpdateChecker() {
  useEffect(() => {
    if (Platform.OS !== 'android' || __DEV__) return;

    const updates = require('sp-react-native-in-app-updates') as typeof import('sp-react-native-in-app-updates');
    const SpInAppUpdates = updates.default;
    const { IAUInstallStatus, IAUUpdateKind } = updates;

    const inAppUpdates = new SpInAppUpdates(false);

    const onStatus = ({ status }: { status: number }) => {
      // Flexible update finished downloading -> restart the app to install it.
      if (status === IAUInstallStatus.DOWNLOADED) inAppUpdates.installUpdate();
    };
    inAppUpdates.addStatusUpdateListener(onStatus);

    (async () => {
      try {
        // Play Store compares version *codes*, so use the Android versionCode as current version.
        const result = await inAppUpdates.checkNeedsUpdate({
          curVersion: Application.nativeBuildVersion ?? '0',
        });
        if (result.shouldUpdate) {
          await inAppUpdates.startUpdate({ updateType: IAUUpdateKind.FLEXIBLE });
        }
      } catch {
        // Not installed from Play Store / no update info available - ignore silently.
      }
    })();

    return () => inAppUpdates.removeStatusUpdateListener(onStatus);
  }, []);

  return null;
}
