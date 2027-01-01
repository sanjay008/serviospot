import { useUiText } from '@/localization/useUiText';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useRegisterMutation, type ApiFailure } from '@/api';
import { AccountModeControl } from '@/components/AccountModeControl';
import { toSessionPatch } from '@/api/mappers';
import { AuthLink, AuthScreen, AuthTitle, authButton } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { CountryCodePicker } from '@/components/CountryCodePicker';
import { Icon } from '@/flow2/components/Icon';
import { Input } from '@/components/Input';
import { Notice } from '@/components/Notice';
import { palette, radius } from '@/constants/theme';
import { continueAfterLogin } from '@/hooks/use-login-gate';
import { useType } from '@/hooks/use-type';
import { homeFor, useApp } from '@/state/store';
import { formatPhoneForCountry, nationalPhoneDigits } from '@/data/format';
import { useApp as useFlowApp } from '@/flow2/state/app';

export default function RegisterScreen() {
  const ui = useUiText();
  const { from, next, role } = useLocalSearchParams<{ from?: string; next?: string; role?: string }>();
  const { session, startSession, hydrate } = useApp();
  const { t } = useFlowApp();
  const tx = (en: string, nl: string) => t({ en, nl });
  const type = useType();
  const [signedInOnOpen] = useState(session.signedIn);
  const [activeRole, setActiveRole] = useState<'customer' | 'vendor'>(() => role === 'vendor' ? 'vendor' : 'customer');
  const [registerUser, { isLoading }] = useRegisterMutation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('06');
  const [countryCode, setCountryCode] = useState('31');
  const [countryName, setCountryName] = useState('Netherlands');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; phone?: string; password?: string }>({});
  const phoneDigits = nationalPhoneDigits(phone, countryCode);

  if (signedInOnOpen) return <Redirect href={homeFor(session) as any} />;

  const finish = (destination: '/customer' | '/vendor' | undefined) => {
    if (!continueAfterLogin(from, next)) router.replace(destination ?? '/customer' as any);
  };

  const chooseRole = (nextRole: 'customer' | 'vendor') => {
    if (nextRole === 'vendor') {
      router.replace({ pathname: '/customer/auth', params: { role: 'vendor', ...(from ? { from, next: next ?? from } : {}) } } as never);
      return;
    }
    setActiveRole(nextRole);
  };

  const submit = async () => {
    if (activeRole === 'vendor') {
      router.replace({ pathname: '/customer/auth', params: { role: 'vendor', ...(from ? { from, next: next ?? from } : {}) } } as never);
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const nextErrors = {
      name: !name.trim() ? tx('Name is required.', 'Naam is verplicht.') : undefined,
      email: !cleanEmail ? tx('Email is required.', 'E-mailadres is verplicht.') : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ? tx('Enter a valid email address.', 'Vul een geldig e-mailadres in.') : undefined,
      phone: !phone.trim() ? tx('Phone number is required.', 'Telefoonnummer is verplicht.') : !/^[0-9\s()\-+]+$/.test(phone.trim()) || phoneDigits.length < 6 || phoneDigits.length > 15 ? tx('Enter a valid phone number.', 'Vul een geldig telefoonnummer in.') : undefined,
      password: !password ? tx('Password is required.', 'Wachtwoord is verplicht.') : password.length < 8 ? tx('Password must be at least 8 characters.', 'Het wachtwoord moet minimaal 8 tekens bevatten.') : undefined,
    };
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setError('');
    try {
      const reply = await registerUser({
        role: 'customer',
        full_name: name.trim(),
        email: cleanEmail,
        password,
        country_code: countryCode,
        phone: phoneDigits,
      }).unwrap();
      const destination = startSession({ name: name.trim(), email: cleanEmail, phone: formatPhoneForCountry(phone, countryCode), mode: 'customer', hasProviderProfile: false });
      hydrate({ session: toSessionPatch(reply) });
      finish(destination);
    } catch (failure) {
      setError((failure as ApiFailure).message || ui('Could not create the account. Try again.'));
    }
  };

  return (
    <AuthScreen back>
      <AuthTitle
        title={tx('Create account', 'Account aanmaken')}
        subtitle={tx('Join ServioSpot.', 'Word lid van ServioSpot.')}
      />
      <View style={styles.modeChoice}>
        <Text style={styles.modeLabel}>{tx('CONTINUE AS', 'VERDER ALS')}</Text>
        <AccountModeControl value={activeRole} customerLabel={tx('Customer', 'Klant')} providerLabel={tx('Provider', 'Aanbieder')} onChange={chooseRole} />
      </View>
      {error ? <Notice tone="error" body={error} /> : null}
      <Input label={tx('Name', 'Naam')} required value={name} onChangeText={(value) => { setName(value); setFieldErrors((current) => ({ ...current, name: undefined })); setError(''); }} placeholder={tx('Name', 'Naam')} error={fieldErrors.name} />
      <Input label={tx('Email', 'E-mail')} required value={email} onChangeText={(value) => { setEmail(value); setFieldErrors((current) => ({ ...current, email: undefined })); setError(''); }} placeholder={tx('Email', 'E-mail')} keyboardType="email-address" autoCapitalize="none" error={fieldErrors.email} />
      <View style={styles.phoneField}>
        <View style={styles.whatsappLabel}>
          <View style={styles.whatsappIconBadge}>
            <Icon name="whatsapp" color="#25D366" size={16} />
          </View>
          <Text style={[styles.phoneLabel, { fontSize: type.label }]}>{tx('WhatsApp number', 'WhatsApp-nummer')}<Text style={styles.required}> *</Text></Text>
        </View>
        <View style={styles.phoneRow}>
          <CountryCodePicker value={countryCode} countryName={countryName} onChange={(code, country) => { setCountryCode(code); setCountryName(country); setPhone(code === '31' ? '06' : ''); setFieldErrors((current) => ({ ...current, phone: undefined })); }} />
          <View style={styles.phoneInput}><Input value={phone} onChangeText={(value) => { setPhone(value); setFieldErrors((current) => ({ ...current, phone: undefined })); setError(''); }} placeholder={countryCode === '31' ? '06 1234 5678' : '98765 43210'} keyboardType="phone-pad" error={fieldErrors.phone} /></View>
        </View>
      </View>
      <Input label={tx('Password', 'Wachtwoord')} required value={password} onChangeText={(value) => { setPassword(value); setFieldErrors((current) => ({ ...current, password: undefined })); setError(''); }} placeholder={tx('At least 8 characters', 'Minimaal 8 tekens')} secure autoCapitalize="none" error={fieldErrors.password} />
      <Button label={tx('Register', 'Registreren')} style={authButton} loading={isLoading} onPress={submit} />
      <AuthLink before={tx('Already have an account?', 'Heb je al een account?')} action={tx('Log in', 'Inloggen')} onPress={() => router.push({ pathname: '/login', params: { role: activeRole, ...(from ? { from, next: next ?? from } : {}) } } as never)} />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  modeChoice: { gap: 6 },
  modeLabel: { color: palette.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.4, paddingHorizontal: 2 },
  phoneField: { gap: 6 },
  whatsappLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  whatsappIconBadge: { width: 24, height: 24, borderRadius: radius.full, backgroundColor: '#E9F8EF', alignItems: 'center', justifyContent: 'center' },
  phoneLabel: { fontWeight: '700', color: palette.ink },
  required: { color: palette.danger, fontWeight: '800' },
  phoneRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  phoneInput: { flex: 1 },
});
