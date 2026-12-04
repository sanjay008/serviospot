import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSwitchRoleMutation } from '@/api';
import { api } from '@/api/baseApi';
import { isExpiredAuth, setAuthToken } from '@/api/client';
import type { ApiRecord } from '@/api/types';
import { Notice } from '@/flow2/components/Notice';
import { palette } from '@/flow2/constants/theme';
import { useApp as useFlow } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';
import { store } from '@/store';

type AccountRole = 'customer' | 'vendor';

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

function failureMessage(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && error.message.trim()) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return 'Could not switch account. Please try again.';
}

function failureStatus(error: unknown) {
  if (error && typeof error === 'object' && 'status' in error) return Number(error.status) || 0;
  return 0;
}

function readSwitch(reply: ApiRecord, requested: AccountRole) {
  const nested = reply.data && typeof reply.data === 'object' && !Array.isArray(reply.data) ? reply.data as ApiRecord : undefined;
  const user = (reply.user && typeof reply.user === 'object' && !Array.isArray(reply.user) ? reply.user : nested?.user) as ApiRecord | undefined;
  const roleValue = textOf(user, 'role') || textOf(reply, 'role') || textOf(nested, 'role') || requested;
  const role: AccountRole = roleValue === 'vendor' || roleValue === 'provider' ? 'vendor' : 'customer';
  if (role !== requested) throw new Error('The server did not switch to the selected account.');
  const token = [reply.token, nested?.token, user?.token, user?.verify_token].find((value) => typeof value === 'string' && value.trim()) as string | undefined;
  if (!token) throw new Error('The server did not return a session token for this account.');
  const idValue = user?.user_id ?? reply.user_id ?? nested?.user_id ?? user?.id ?? user?.account_id ?? reply.id ?? nested?.id;
  const accountId = typeof idValue === 'string' || typeof idValue === 'number' ? idValue : undefined;
  const name = textOf(user, 'full_name', 'name', 'first_name');
  const email = textOf(user, 'email');
  const phone = textOf(user, 'phone', 'whatsapp_number');
  const vendorProfileComplete = flag(reply.vendor_profile_complete) || flag(nested?.vendor_profile_complete) || flag(user?.vendor_profile_complete);
  const emailRequired = flag(reply.email_required) || flag(nested?.email_required) || flag(user?.email_required);
  const profileComplete = reply.profile_complete ?? nested?.profile_complete ?? user?.profile_complete;
  return { token, role, accountId, name, email, phone, vendorProfileComplete, emailRequired, profileComplete };
}

export function RoleSwitch() {
  const { session, startSession } = useSession();
  const { setRole, setCustomerAccount, patchOnboarding, t } = useFlow();
  const type = useType();
  const [switchRole] = useSwitchRoleMutation();
  const [error, setError] = useState('');
  const [pending, setPending] = useState<AccountRole | null>(null);
  const active: AccountRole = session.signedIn && session.mode === 'provider' ? 'vendor' : 'customer';

  const choose = async (next: AccountRole) => {
    if (pending || next === active) return;
    setError('');
    if (!session.signedIn) {
      router.push(`/customer/auth?role=${next}` as never);
      return;
    }
    setPending(next);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      setPending(null);
      setError('The switch took too long. Please try again.');
    }, 12000);
    try {
      const reply = await switchRole({ role: next }).unwrap();
      if (timedOut) return;
      const account = readSwitch(reply, next);
      await setAuthToken(account.token);
      store.dispatch(api.util.resetApiState());
      setRole(next);
      setCustomerAccount({
        name: account.name,
        email: account.emailRequired ? '' : account.email,
        phone: account.phone,
        emailRequired: account.emailRequired,
      });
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
      if (next === 'vendor') {
        if (!account.vendorProfileComplete) {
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
        router.replace('/vendor' as never);
        return;
      }
      if (account.emailRequired || account.profileComplete === false || account.profileComplete === 0 || !account.name) {
        router.replace('/customer/profile-edit?required=1' as never);
        return;
      }
      router.replace(destination as never);
    } catch (failure) {
      const message = failureMessage(failure);
      if (isExpiredAuth(failureStatus(failure), message)) {
        router.push(`/customer/auth?role=${next}` as never);
        return;
      }
      if (!timedOut) setError(message);
    } finally {
      clearTimeout(timer);
      setPending(null);
    }
  };

  const customerLabel = t({ en: 'Customer', nl: 'Klant' });
  const providerLabel = t({ en: 'Provider', nl: 'Aanbieder' });

  return (
    <View style={styles.card}>
      <Text style={[styles.title, { fontSize: type.sectionTitle }]}>{t({ en: 'Account mode', nl: 'Accountmodus' })}</Text>
      <Text style={[styles.hint, { fontSize: type.small }]}>
        {session.signedIn
          ? t({ en: 'One login covers both. The other side opens automatically.', nl: 'Eén login geldt voor beide. De andere kant opent automatisch.' })
          : t({ en: 'Log in once. After that, the other side opens automatically.', nl: 'Log één keer in. Daarna opent de andere kant automatisch.' })}
      </Text>
      <View style={styles.track}>
        <View pointerEvents="none" style={[styles.thumb, active === 'vendor' ? styles.thumbRight : styles.thumbLeft]} />
        <Segment label={customerLabel} selected={active === 'customer'} loading={pending === 'customer'} onPress={() => { void choose('customer'); }} />
        <Segment label={providerLabel} selected={active === 'vendor'} loading={pending === 'vendor'} onPress={() => { void choose('vendor'); }} />
      </View>
      {error ? <Notice tone="error" body={error} /> : null}
    </View>
  );
}

function Segment({ label, selected, loading, onPress }: { label: string; selected: boolean; loading: boolean; onPress: () => void }) {
  const type = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.segment}>
      <View style={styles.segmentInner}>
        {loading ? <ActivityIndicator size="small" color={selected ? palette.accentDark : palette.muted} /> : <View style={[styles.dot, selected && styles.dotSelected]} />}
        <Text numberOfLines={1} style={[styles.segmentLabel, { fontSize: type.small }, selected && styles.segmentLabelSelected]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  title: { color: palette.ink, fontWeight: '800' },
  hint: { color: palette.muted },
  track: { flexDirection: 'row', position: 'relative', padding: 4, borderRadius: 999, backgroundColor: '#E6E0F4' },
  thumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    width: '48%',
    borderRadius: 999,
    backgroundColor: palette.white,
    shadowColor: '#1F1A33',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  thumbLeft: { left: 4 },
  thumbRight: { right: 4 },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#C9C2DC' },
  dotSelected: { backgroundColor: palette.accentDark },
  segmentLabel: { color: palette.muted, fontWeight: '700' },
  segmentLabelSelected: { color: palette.accentDark, fontWeight: '800' },
});
