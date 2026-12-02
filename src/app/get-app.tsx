import { Redirect } from 'expo-router';

/** Store fallback URL. When the app is installed, open the normal home flow. */
export default function GetApp() {
  return <Redirect href="/" />;
}
