import { AccountRecovery } from '@/flow2/components/AccountRecovery';
import { useUiText } from '@/localization/useUiText';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLoginMutation, type ApiFailure, type ApiRecord } from '@/api';
import { AccountModeControl } from '@/components/AccountModeControl';
import { toSessionPatch } from '@/api/mappers';
import { AuthLink, AuthScreen, AuthTitle, authButton } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Notice } from '@/components/Notice';
import { palette } from '@/constants/theme';
import { continueAfterLogin } from '@/hooks/use-login-gate';
import { useType } from '@/hooks/use-type';
import { homeFor, useApp } from '@/state/store';

function textField(record: ApiRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export default function LoginScreen() {
  const ui = useUiText();
  const { role, from, next } = useLocalSearchParams<{ role?: string; from?: string; next?: string }>();
  const [activeRole, setActiveRole] = useState<'customer' | 'vendor'>(() => role === 'vendor' ? 'vendor' : 'customer');
  const { session, startSession, hydrate } = useApp();
  const type = useType();
  const [signedInOnOpen] = useState(session.signedIn);
  const [login, { isLoading }] = useLoginMutation();
  const [blocked, setBlocked] = useState<{ detail: string; countryCode?: string } | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [resetNote, setResetNote] = useState(false);

  useEffect(() => {
    if (__DEV__ && signedInOnOpen && session.signedIn) {
      console.log(`[AUTH FLOW] Password login skipped: saved session is active (role=${session.mode}).`);
    }
  }, [session.signedIn, session.mode, signedInOnOpen]);

  const submit = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const nextErrors = {
      email: !cleanEmail ? ui('Email is required.') : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ? ui('Enter a valid email address.') : undefined,
      password: !password ? ui('Password is required.') : password.length < 8 ? ui('Password must be at least 8 characters.') : undefined,
    };
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setError('');
    try {
      if (__DEV__) console.log(`[AUTH FLOW] Password login started (role=${activeRole}).`);
      const reply = await login({ email: cleanEmail, password, role: activeRole }).unwrap();
      if (!reply.token) throw new Error(ui('Could not log in. Try again.'));
      const user = reply.user && typeof reply.user === 'object' ? (reply.user as ApiRecord) : reply;
      const destination = startSession({
        name: textField(user, 'full_name', 'name') || cleanEmail,
        email: textField(user, 'email') || cleanEmail,
        phone: textField(user, 'phone'),
        mode: activeRole === 'vendor' ? 'provider' : 'customer',
        // A vendor counts as set up once a plan is picked, so a reopen mid-flow lands on the plan screen.
        hasProviderProfile: false,
      });
      hydrate({ session: toSessionPatch(reply) });
      if (!continueAfterLogin(from, next)) router.replace(destination as any);
    } catch (failure) {
      if ((failure as ApiFailure).status === 403) {
        setPassword('');
        setBlocked({ detail: cleanEmail });
        return;
      }
      setError((failure as ApiFailure).message || ui('Could not log in. Try again.'));
    }
  };

  if (signedInOnOpen) return <Redirect href={homeFor(session) as any} />;

  return (
    <AuthScreen back>
      {blocked && <AccountRecovery initial={blocked} onClose={() => setBlocked(null)} />}
      <AuthTitle title={ui('Welcome back')} subtitle={activeRole === 'vendor' ? ui('Log in to your provider account.') : ui('Log in to your account.')} />
      <View style={styles.modeChoice}>
        <Text style={styles.modeLabel}>{ui('CONTINUE AS')}</Text>
        <AccountModeControl value={activeRole} customerLabel={ui('Customer')} providerLabel={ui('Provider')} onChange={setActiveRole} />
      </View>
      {error ? <Notice tone="error" body={error} /> : null}
      {resetNote ? <Notice tone="info" body={ui('Password reset is not available yet. Contact support to reset your password.')} /> : null}
      <Input label={ui('Email')} required value={email} onChangeText={(value) => { setEmail(value); setFieldErrors((current) => ({ ...current, email: undefined })); setError(''); }} placeholder={ui('Email address')} keyboardType="email-address" autoCapitalize="none" error={fieldErrors.email} />
      <Input label={ui('Password')} required value={password} onChangeText={(value) => { setPassword(value); setFieldErrors((current) => ({ ...current, password: undefined })); setError(''); }} placeholder={ui('At least 8 characters')} secure autoCapitalize="none" error={fieldErrors.password} />
      <Button
        label={ui('Log in')}
        style={authButton}
        loading={isLoading}
        onPress={submit}
      />
      <Pressable onPress={() => setResetNote(true)} style={styles.forgot}>
        <Text style={[styles.forgotText, { fontSize: type.secondary }]}>{ui('Forgot password?')}</Text>
      </Pressable>
      <AuthLink before={ui('Don\'t have an account?')} action={ui('Register')} onPress={() => router.push(activeRole === 'vendor' ? { pathname: '/customer/auth', params: { role: 'vendor', ...(from ? { from, next: next ?? from } : {}) } } as Href : { pathname: '/register', params: { role: 'customer', ...(from ? { from, next: next ?? from } : {}) } } as Href)} />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  modeChoice: { gap: 6 },
  modeLabel: { color: palette.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.4, paddingHorizontal: 2 },
  forgot: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  forgotText: { color: palette.accentDark, fontWeight: '700' },
});
