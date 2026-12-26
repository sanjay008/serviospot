import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useContactAdminMutation, type ApiFailure } from '@/api';
import { ticketIdentity } from '@/api/accountRecovery';
import { palette } from '@/constants/theme';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { Button } from './Button';
import { Icon } from './Icon';
import { Input } from './Input';
import { Notice } from './Notice';
import { OnboardingSheet } from './OnboardingSheet';

export function AccountRecovery({ initial, onClose }: {
  initial: { detail: string; countryCode?: string };
  onClose: () => void;
}) {
  const ui = useUiText();
  const type = useType();
  const [editing, setEditing] = useState(false);
  const [detail, setDetail] = useState(initial.detail);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [ticket, setTicket] = useState('');
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [submit, { isLoading }] = useContactAdminMutation();

  const send = async () => {
    if (isLoading) return;
    const identity = ticketIdentity(detail, initial.countryCode);
    const issues: Record<string, string> = {};
    if (!identity) issues.login_detail = ui('Enter an email or a phone number with +31 or +91.');
    if (!message.trim()) issues.message = ui('Enter a message.');
    setFields(issues);
    setError('');
    if (!identity || !message.trim()) return;
    try {
      const result = await submit({ ...identity, name: name.trim(), message: message.trim() }).unwrap();
      setTicket(result.ticket_number);
    } catch (failure) {
      const apiError = failure as ApiFailure;
      setFields(apiError.errors ?? {});
      setError(ui(apiError.message || 'Ticket submission could not be confirmed.'));
    }
  };

  return (
    <OnboardingSheet visible onClose={() => { if (!isLoading) onClose(); }}>
      <Icon name={ticket ? 'check' : editing ? 'mail' : 'lock'} size={30} color={palette.accent} />
      <Text style={[styles.title, { fontSize: type.sectionTitle }]}>
        {ui(ticket ? 'Ticket submitted' : editing ? 'Contact Admin' : 'Account deleted')}
      </Text>
      {ticket ? (
        <>
          <Notice tone="success" body={ui('Ticket {number} submitted. Admin will contact you soon.', { number: ticket })} />
          <Button label={ui('Back to login')} onPress={onClose} />
        </>
      ) : editing ? (
        <>
          {!!error && <Notice tone="error" body={error} />}
          <Input label={ui('Login details')} required value={detail} autoCapitalize="none" editable={!isLoading}
            onChangeText={setDetail} error={fields.login_detail || fields.email || fields.phone || fields.country_code} />
          <Input label={ui('Name')} optionalLabel={ui('Optional')} value={name} autoCapitalize="words"
            editable={!isLoading} onChangeText={setName} error={fields.name} />
          <Input label={ui('Message')} required multiline value={message} editable={!isLoading}
            placeholder={ui('Tell us why you want to reactivate your account.')} onChangeText={setMessage} error={fields.message} />
          <Button label={ui('Submit ticket')} loading={isLoading} onPress={send} />
        </>
      ) : (
        <>
          <Text style={[styles.body, { fontSize: type.body }]}>{ui('Your account has been deleted. Please contact admin.')}</Text>
          <Button label={ui('Contact Admin')} onPress={() => setEditing(true)} />
          <Button label={ui('Cancel')} variant="secondary" onPress={onClose} />
        </>
      )}
    </OnboardingSheet>
  );
}

const styles = StyleSheet.create({
  title: { color: palette.ink, fontWeight: '800' },
  body: { color: palette.inkSecondary, lineHeight: 23 },
});
