import { Redirect } from 'expo-router';

import { homeFor, useApp as useSessionApp } from '@/state/store';

export default function EntryScreen() {
  const { session, restored } = useSessionApp();

  if (!restored) return null;
  if (session.signedIn) return <Redirect href={homeFor(session) as never} />;
  return <Redirect href="/customer" />;
}
