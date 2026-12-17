import { useRef, useState } from 'react';

import { useSwitchRoleMutation } from '@/api';
import { api } from '@/api/baseApi';
import { isExpiredAuth, setAuthToken } from '@/api/client';
import type { ApiRecord } from '@/api/types';
import { useApp as useFlow } from '@/flow2/state/app';
import { useApp as useSession } from '@/state/store';
import { store } from '@/store';

export type AccountRole = 'customer' | 'vendor';

type SwitchAccount = {
  token: string;
  role: AccountRole;
  accountId?: string | number;
  name: string;
  email: string;
  phone: string;
  vendorProfileComplete: boolean;
  emailRequired: boolean;
  profileComplete?: unknown;
};

export type AccountSwitchResult =
  | { ok: true; destination: '/customer' | '/vendor'; account: SwitchAccount }
  | { ok: false; message: string; expiredAuth: boolean };

function textOf(record: ApiRecord | undefined, ...keys: string[]) {
  for (const key of keys) {
    const value = record?.[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
}

function flag(value: unknown) {
  return value === true || value === 1 || value === '1';
}

function readSwitch(reply: ApiRecord, requested: AccountRole): SwitchAccount {
  const nested = reply.data && typeof reply.data === 'object' && !Array.isArray(reply.data) ? reply.data as ApiRecord : undefined;
  const user = (reply.user && typeof reply.user === 'object' && !Array.isArray(reply.user) ? reply.user : nested?.user) as ApiRecord | undefined;
  const roleValue = textOf(user, 'role') || textOf(reply, 'role') || textOf(nested, 'role') || requested;
  const role: AccountRole = roleValue === 'vendor' || roleValue === 'provider' ? 'vendor' : 'customer';
  if (role !== requested) throw new Error('The server did not switch to the selected account.');
  const token = [reply.token, nested?.token, user?.token, user?.verify_token].find((value) => typeof value === 'string' && value.trim()) as string | undefined;
  if (!token) throw new Error('The server did not return a session token for this account.');
  const idValue = user?.user_id ?? reply.user_id ?? nested?.user_id ?? user?.id ?? user?.account_id ?? reply.id ?? nested?.id;
  const accountId = typeof idValue === 'string' || typeof idValue === 'number' ? idValue : undefined;
  const vendorProfileComplete = flag(reply.vendor_profile_complete) || flag(nested?.vendor_profile_complete) || flag(user?.vendor_profile_complete);
  const emailRequired = flag(reply.email_required) || flag(nested?.email_required) || flag(user?.email_required);
  return {
    token,
    role,
    accountId,
    name: textOf(user, 'full_name', 'name', 'first_name'),
    email: textOf(user, 'email'),
    phone: textOf(user, 'phone', 'whatsapp_number'),
    vendorProfileComplete,
    emailRequired,
    profileComplete: reply.profile_complete ?? nested?.profile_complete ?? user?.profile_complete,
  };
}

function failureStatus(error: unknown) {
  if (error && typeof error === 'object' && 'status' in error) return Number(error.status) || 0;
  return 0;
}

function failureMessage(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && error.message.trim()) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return 'Could not switch account. Please try again.';
}

export function useAccountSwitch() {
  const { session, startSession } = useSession();
  const { setRole, setCustomerAccount, patchOnboarding } = useFlow();
  const [switchRole] = useSwitchRoleMutation();
  const [pendingRole, setPendingRole] = useState<AccountRole | null>(null);
  const switching = useRef(false);

  const switchAccount = async (next: AccountRole, beforeSessionCommit?: () => void): Promise<AccountSwitchResult> => {
    if (switching.current) return { ok: false, message: 'An account switch is already in progress.', expiredAuth: false };
    if (!session.signedIn) return { ok: false, message: 'Please log in to switch accounts.', expiredAuth: false };
    switching.current = true;
    setPendingRole(next);
    let timedOut = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        reject(new Error('The switch took too long. Please try again.'));
      }, 12000);
    });
    try {
      const reply = await Promise.race([switchRole({ role: next }).unwrap(), timeout]);
      if (timedOut) return { ok: false, message: 'The switch took too long. Please try again.', expiredAuth: false };
      const account = readSwitch(reply, next);
      await setAuthToken(account.token);
      store.dispatch(api.util.resetApiState());
      beforeSessionCommit?.();
      setRole(next);
      setCustomerAccount({ name: account.name, email: account.emailRequired ? '' : account.email, phone: account.phone, emailRequired: account.emailRequired });
      const destination = startSession({
        name: account.name || account.email || account.phone,
        email: account.emailRequired ? '' : account.email,
        phone: account.phone,
        mode: next === 'vendor' ? 'provider' : 'customer',
        hasProviderProfile: next === 'vendor' && account.vendorProfileComplete,
        accountId: account.accountId,
        vendorProfileComplete: account.vendorProfileComplete ? 1 : 0,
        authResponse: reply,
      });
      if (next === 'vendor' && !account.vendorProfileComplete) {
        patchOnboarding({
          name: account.name,
          email: account.emailRequired ? '' : account.email,
          emailRequired: account.emailRequired,
          phone: account.phone,
          password: '',
          accountCreated: true,
          emailVerified: !account.emailRequired,
          phoneVerified: true,
          profileName: account.name,
        });
      }
      return { ok: true, destination, account };
    } catch (error) {
      return { ok: false, message: failureMessage(error), expiredAuth: isExpiredAuth(failureStatus(error), failureMessage(error)) };
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      switching.current = false;
      setPendingRole(null);
    }
  };

  return { switchAccount, pendingRole };
}
