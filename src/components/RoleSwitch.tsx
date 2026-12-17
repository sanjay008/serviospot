import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AccountModeControl } from '@/components/AccountModeControl';
import { Notice } from '@/flow2/components/Notice';
import { palette } from '@/flow2/constants/theme';
import { useApp as useSession } from '@/state/store';
import { useAccountSwitch } from '@/hooks/use-account-switch';
import { useApp as useFlow } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

export function RoleSwitch() {
  const ui = useUiText();
  const { session } = useSession();
  const { t } = useFlow();
  const type = useType();
  const { switchAccount, pendingRole } = useAccountSwitch();
  const [error, setError] = useState('');
  const active = session.signedIn && session.mode === 'provider' ? 'vendor' : 'customer';

  const choose = async (next: 'customer' | 'vendor') => {
    if (pendingRole || next === active) return;
    setError('');
    if (!session.signedIn) {
      router.push(`/customer/auth?role=${next}` as never);
      return;
    }
    const result = await switchAccount(next);
    if (!result.ok) {
      if (result.expiredAuth) {
        router.push(`/customer/auth?role=${next}` as never);
        return;
      }
      setError(result.message || ui('Could not switch account. Please try again.'));
      return;
    }
    if (next === 'vendor') {
      router.replace('/vendor' as never);
      return;
    }
    const { account } = result;
    if (account.emailRequired || account.profileComplete === false || account.profileComplete === 0 || !account.name) {
      router.replace('/customer/profile-edit?required=1' as never);
      return;
    }
    router.replace(result.destination as never);
  };

  const customerLabel = t({ en: 'Customer', nl: 'Klant' });
  const providerLabel = t({ en: 'Provider', nl: 'Aanbieder' });
  return (
    <View style={styles.card}>
      <Text style={[styles.title, { fontSize: type.small }]}>{t({ en: 'SWITCH ACCOUNT', nl: 'WISSEL ACCOUNT' })}</Text>
      <AccountModeControl value={active} customerLabel={customerLabel} providerLabel={providerLabel} loadingRole={pendingRole} onChange={(next) => { void choose(next); }} />
      {error ? <Notice tone="error" body={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 7, padding: 12, borderRadius: 16, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  title: { color: palette.muted, fontWeight: '700', letterSpacing: 0.7, paddingHorizontal: 2 },
});
