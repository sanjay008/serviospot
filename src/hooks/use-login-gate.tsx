import { router, usePathname, type Href } from 'expo-router';
import { useState } from 'react';

import { ConfirmModal } from '@/components/ConfirmModal';
import { useApp } from '@/state/store';
import { useApp as useFlowApp } from '@/flow2/state/app';

/**
 * Guests can browse caterer details freely. Requests, chat, and favorites call `requireLogin`,
 * which runs them for a signed-in user and otherwise shows the login popup. Render `gate` once.
 */
export function useLoginGate() {
  const { session } = useApp();
  const { t } = useFlowApp();
  const here = usePathname();
  const [next, setNext] = useState<string | null>(null);

  const requireLogin = (target: string, run: () => void = () => router.push(target as Href)) => {
    if (session.signedIn) run();
    else setNext(target);
  };

  const gate = (
    <ConfirmModal
      visible={next !== null}
      icon="lock"
      title={t({ en: 'Login required', nl: 'Inloggen vereist' })}
      body={t({ en: 'Log in or create an account to send a request, save a favorite, or use chat. Caterer details stay open without login. Phone numbers and email addresses are not shown.', nl: 'Log in of maak een account aan om een aanvraag te versturen, een favoriet op te slaan of chat te gebruiken. Je kunt cateraardetails zonder in te loggen bekijken. Telefoonnummers en e-mailadressen worden niet getoond.' })}
      confirmLabel={t({ en: 'Log in', nl: 'Inloggen' })}
      cancelLabel={t({ en: 'Not now', nl: 'Niet nu' })}
      onConfirm={() => {
        const target = next ?? here;
        setNext(null);
        router.push(`/customer/auth?role=customer&from=${encodeURIComponent(here)}&next=${encodeURIComponent(target)}` as Href);
      }}
      onClose={() => setNext(null)}
    />
  );

  return { requireLogin, gate };
}

/** After a login that started from the popup: close the login screens, then open what the user asked for. */
export function continueAfterLogin(from: string | undefined, next: string | undefined) {
  if (!from) return false;
  router.dismissTo(from as Href);
  if (next && next !== from) router.push(next as Href);
  return true;
}
