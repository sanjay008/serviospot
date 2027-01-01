import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useContactAdminMutation, type ApiFailure } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Header } from '@/flow2/components/Header';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

const KINDS = [
  { value: 'idea', en: 'New idea', nl: 'Nieuw idee', subject: 'New idea' },
  { value: 'service', en: 'New service', nl: 'Nieuwe dienst', subject: 'New service' },
  { value: 'issue', en: 'Issue', nl: 'Probleem', subject: 'Issue' },
  { value: 'other', en: 'Other', nl: 'Anders', subject: 'Other feedback' },
] as const;

export default function TicketScreen() {
  const { t } = useApp();
  const { session } = useSession();
  const type = useType();
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('idea');
  const [email, setEmail] = useState(session.email || '');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [ticket, setTicket] = useState('');
  const [submit, submitState] = useContactAdminMutation();
  const selected = KINDS.find((item) => item.value === kind) ?? KINDS[0];

  const send = async () => {
    const message = description.trim();
    const mail = email.trim();
    if (!message) {
      setFieldErrors({ message: t({ en: 'Enter a description.', nl: 'Vul een beschrijving in.' }) });
      setError(t({ en: 'Enter a description.', nl: 'Vul een beschrijving in.' }));
      return;
    }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setFieldErrors({ email: t({ en: 'Enter a valid email address.', nl: 'Vul een geldig e-mailadres in.' }) });
      setError(t({ en: 'Enter a valid email address.', nl: 'Vul een geldig e-mailadres in.' }));
      return;
    }
    setError('');
    setFieldErrors({});
    try {
      const identity = mail || session.email || session.phone || 'guest';
      const result = await submit({
        login_detail: identity,
        email: mail,
        phone: session.phone || '',
        country_code: '',
        name: session.name || '',
        message,
        subject: selected.subject,
      }).unwrap();
      setTicket(result.ticket_number);
    } catch (failure) {
      const apiError = failure as ApiFailure;
      setFieldErrors(apiError.errors ?? {});
      setError(apiError.errors?.message || apiError.errors?.email || apiError.message || t({ en: 'Ticket could not be sent. Please try again.', nl: 'Ticket kon niet worden verstuurd. Probeer opnieuw.' }));
    }
  };

  return (
    <Screen
      header={<Header title={t({ en: 'Send a ticket', nl: 'Ticket versturen' })} subtitle={t({ en: 'Ideas, services, issues', nl: 'Ideeën, diensten, problemen' })} back />}
      footer={!ticket ? <Button label={t({ en: 'Submit ticket', nl: 'Ticket versturen' })} loading={submitState.isLoading} onPress={() => void send()} /> : undefined}>
      {ticket ? (
        <Notice
          tone="success"
          title={t({ en: 'Ticket received', nl: 'Ticket ontvangen' })}
          body={t({ en: `Your ticket number is ${ticket}.`, nl: `Je ticketnummer is ${ticket}.` })}
        />
      ) : null}
      {error ? <Notice tone="error" body={error} /> : null}

      {!ticket ? (
        <>
          <Text style={[styles.label, { fontSize: type.label }]}>{t({ en: 'Type', nl: 'Type' })}<Text style={styles.required}> *</Text></Text>
          <View style={styles.row}>
            {KINDS.map((item) => (
              <Pressable
                key={item.value}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === item.value }}
                onPress={() => setKind(item.value)}
                style={[styles.chip, kind === item.value && styles.chipOn]}>
                <Text style={[styles.chipText, { fontSize: type.caption }, kind === item.value && styles.chipTextOn]}>{t({ en: item.en, nl: item.nl })}</Text>
              </Pressable>
            ))}
          </View>

          <Input
            label={t({ en: 'Email address', nl: 'E-mailadres' })}
            optionalLabel={t({ en: 'Optional', nl: 'Optioneel' })}
            value={email}
            onChangeText={setEmail}
            placeholder={t({ en: 'So we can reply', nl: 'Zodat we kunnen antwoorden' })}
            keyboardType="email-address"
            autoCapitalize="none"
            error={fieldErrors.email}
          />
          <Input
            label={t({ en: 'Description', nl: 'Beschrijving' })}
            required
            value={description}
            onChangeText={setDescription}
            placeholder={t({ en: 'Tell us your idea, service request, or issue', nl: 'Beschrijf je idee, dienst of probleem' })}
            multiline
            error={fieldErrors.message}
          />
        </>
      ) : (
        <Button label={t({ en: 'Done', nl: 'Klaar' })} variant="secondary" onPress={() => router.back()} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: palette.ink, fontWeight: '700' },
  required: { color: palette.danger, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  chipText: { color: palette.inkSecondary, fontWeight: '600' },
  chipTextOn: { color: palette.accentDark, fontWeight: '700' },
});
