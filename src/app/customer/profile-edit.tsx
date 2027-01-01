import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { API_ENABLED, useGetMeQuery, useUpdateMeMutation } from '@/api';
import { customerMeRecord, personNameFrom, textOf, usablePersonName } from '@/api/mappers';
import { PhotoPicker } from '@/components/PhotoPicker';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useApp as useSessionApp } from '@/state/store';

export default function CustomerProfileEditScreen() {
  const { required } = useLocalSearchParams<{ required?: string }>();
  const requiredProfile = required === '1';
  const { customerAccount, setCustomerAccount, t } = useApp();
  const { hydrate, session } = useSessionApp();
  const type = useType();
  const [updateMe, updateState] = useUpdateMeMutation();
  const meQuery = useGetMeQuery(session.accountId, {
    skip: !API_ENABLED || !session.signedIn || session.accountId === undefined,
  });
  const me = customerMeRecord(meQuery.data);
  const savedPhone = textOf(me, 'phone', 'phone_number', 'whatsapp_number')?.trim() || customerAccount?.phone || session.phone || '';
  const savedEmail = textOf(me, 'email')?.trim() || customerAccount?.email || session.email || '';
  const savedName = personNameFrom(me, savedPhone, savedEmail)
    || usablePersonName(customerAccount?.name, savedPhone, savedEmail)
    || usablePersonName(session.name, savedPhone, savedEmail);
  const savedPhoto = textOf(me, 'photo', 'avatar', 'profile_image', 'profile_photo', 'image')?.trim() || customerAccount?.photo || '';
  const [editedName, setName] = useState<string | undefined>();
  const [editedEmail, setEmail] = useState<string | undefined>();
  const [editedPhone, setPhone] = useState<string | undefined>();
  const [editedPhoto, setPhoto] = useState<string | undefined>();
  const name = editedName ?? savedName;
  const email = editedEmail ?? savedEmail;
  const phone = editedPhone ?? savedPhone;
  const photo = editedPhoto ?? savedPhoto;
  const [error, setError] = useState('');
  const emailRequired = customerAccount?.emailRequired === true;

  const save = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = usablePersonName(name, phone, cleanEmail);
    if (!cleanName) {
      setError(t({ en: 'Please enter your name.', nl: 'Vul je naam in.' }));
      return;
    }
    if (emailRequired && !cleanEmail) {
      setError(t({ en: 'Enter a real email address to complete your profile.', nl: 'Vul een geldig e-mailadres in om je profiel te voltooien.' }));
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(t({ en: 'Enter a valid email address.', nl: 'Vul een geldig e-mailadres in.' }));
      return;
    }
    if (phone.trim() && !/^[+()0-9\s-]{8,20}$/.test(phone.trim())) {
      setError(t({ en: 'Enter a valid phone number.', nl: 'Vul een geldig telefoonnummer in.' }));
      return;
    }

    if (session.accountId === undefined || String(session.accountId).trim() === '') {
      setError(t({ en: 'Your account ID is not loaded yet. Sign in again, then retry saving.', nl: 'Je account-ID is nog niet geladen. Log opnieuw in en probeer opnieuw.' }));
      return;
    }

    setError('');
    if (API_ENABLED) {
      try {
        await updateMe({
          id: session.accountId,
          name: cleanName,
          full_name: cleanName,
          email: cleanEmail || undefined,
          phone: phone.trim() || undefined,
          photo: photo || undefined,
        }).unwrap();
      } catch (failure) {
        const message =
          failure && typeof failure === 'object' && 'message' in failure && typeof (failure as { message: unknown }).message === 'string'
            ? (failure as { message: string }).message
            : t({ en: 'Could not save your profile. Please try again.', nl: 'Profiel kon niet worden opgeslagen. Probeer opnieuw.' });
        setError(message);
        return;
      }
    }

    setCustomerAccount({ name: cleanName, email: cleanEmail, phone: phone.trim(), photo, emailRequired: false });
    hydrate({ session: { name: cleanName, email: cleanEmail, phone: phone.trim() } });
    if (requiredProfile) router.replace('/customer' as never);
    else router.back();
  };

  return (
    <Screen header={<Header title={t({ en: 'Edit profile', nl: 'Profiel bewerken' })} subtitle={t({ en: 'Update your personal details', nl: 'Werk je persoonlijke gegevens bij' })} back={!requiredProfile} />}>
      <Card style={styles.photoCard}>
        <PhotoPicker
          centered
          shape="logo"
          label={t({ en: 'Profile photo', nl: 'Profielfoto' })}
          value={photo}
          onChange={setPhoto}
        />
        <Text style={[styles.photoHint, { fontSize: type.small, lineHeight: leading(type.small, 6) }]}>
          {t({ en: 'Choose a clear photo so providers can recognise you.', nl: 'Kies een duidelijke foto zodat providers je kunnen herkennen.' })}
        </Text>
      </Card>

      <Card style={styles.form}>
        <Text style={[styles.sectionTitle, { fontSize: type.sectionTitle }]}>{t({ en: 'Personal details', nl: 'Persoonlijke gegevens' })}</Text>
        <Input label={t({ en: 'Full name', nl: 'Volledige naam' })} required value={name} onChangeText={setName} placeholder={t({ en: 'Your name', nl: 'Je naam' })} autoCapitalize="words" />
        <Input
          label={t({ en: 'Email address', nl: 'E-mailadres' })}
          required={emailRequired}
          optionalLabel={!emailRequired ? t({ en: 'Optional', nl: 'Optioneel' }) : undefined}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setError('');
          }}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Input label={t({ en: 'Phone number', nl: 'Telefoonnummer' })} value={phone} onChangeText={setPhone} placeholder="+31 6 1234 5678" keyboardType="phone-pad" />
        {error ? <Notice tone="error" body={error} /> : null}
      </Card>

      <Button label={t({ en: 'Save changes', nl: 'Wijzigingen opslaan' })} loading={updateState.isLoading} onPress={() => void save()} style={styles.save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photoCard: { alignItems: 'center', paddingVertical: 18 },
  photoHint: { color: palette.muted, textAlign: 'center', maxWidth: 270 },
  form: { gap: 13 },
  sectionTitle: { color: palette.ink, fontWeight: '800', marginBottom: 2 },
  save: { minHeight: 54, marginTop: 2 },
});
