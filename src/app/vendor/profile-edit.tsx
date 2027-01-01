import { VendorImagesPanel } from '@/flow2/components/VendorImagesPanel';
import { useVendorContact } from '@/flow2/components/VendorContact';
import { normalizeVendorPhone } from '@/data/format';
import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useUpdateMeMutation, useDeleteVendorImageMutation, useGetVendorImagesQuery, useGetVendorOnboardingQuery, useGetVendorProfileQuery, useUpdateVendorProfileMutation, useUploadVendorImagesMutation } from '@/api';
import { recordOf, textOf, vendorNames } from '@/api/mappers';
import { parseVendorImages } from '@/api/vendorImages';
import { planFeaturesOf } from '@/payments/planFeatures';
import { VendorIdentity } from '@/flow2/components/VendorIdentity';
import { pickVendorImage } from '@/flow2/data/pickVendorImage';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useApp as useSession } from '@/state/store';
import { useType } from '@/hooks/use-type';

export default function VendorProfileEditScreen() {
  const ui = useUiText();
  const { onboarding, patchOnboarding, t } = useApp();
  const { session, restored, hydrate } = useSession();
  const tx = (en: string) => t({ en, nl: en });
  const type = useType();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const imagesQuery = useGetVendorImagesQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  const [updateVendorProfile, updateState] = useUpdateVendorProfileMutation();
  const [uploadVendorImages, uploadImagesState] = useUploadVendorImagesMutation();
  const [deleteVendorImage, deleteImageState] = useDeleteVendorImageMutation();
  const onboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const names = vendorNames(profileQuery.data, onboardingQuery.data);
  const [editedProfileName, setProfileName] = useState<string>();
  const [editedCompany, setCompany] = useState<string>();
  const profileName = editedProfileName ?? (names.profileName || onboarding.profileName);
  const company = editedCompany ?? (names.company || onboarding.company);
  const contact = useVendorContact({ profile: profileQuery.data, onboardingData: onboardingQuery.data });
  const [updateMe, accountState] = useUpdateMeMutation();
  const [editedPhone, setPhone] = useState<string>();
  const [editedEmail, setEmail] = useState<string>();
  const phone = editedPhone ?? contact.phone;
  const email = editedEmail ?? contact.email;
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizeVendorPhone(phone);
  const emailChanged = cleanEmail !== contact.email.toLowerCase();
  const phoneChanged = cleanPhone !== contact.phone;
  const [attempted, setAttempted] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const contactTop = useRef(0);
  const emailError = emailChanged && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || /@dummy\.com$/i.test(cleanEmail))
    ? ui('Enter a valid email address.') : undefined;
  const digits = cleanPhone.replace(/[^0-9]/g, '');
  const phoneError = phoneChanged && (!/^\+?[\d ().-]+$/.test(cleanPhone) || digits.length < 7 || digits.length > 15)
    ? t({ en: 'Enter a mobile number with 7 to 15 digits.', nl: 'Vul een mobiel nummer met 7 tot 15 cijfers in.' }) : undefined;

  const record = recordOf(profileQuery.data, 'profile', 'vendor', 'provider');
  const images = parseVendorImages(imagesQuery.data, record);
  const features = planFeaturesOf(imagesQuery.data, profileQuery.data, record);
  const headerCustom = features.present ? features.headerMode === 'custom' : true;
  const savedLogo = images.logo ?? (imagesQuery.data || (record && 'logo' in record) ? '' : textOf(record, 'image', 'profile_photo') || onboarding.profileImageUri || '');
  const savedHeader = images.header_image ?? '';
  const savedCity = textOf(record, 'city') || onboarding.city;
  const savedStory = textOf(record, 'story', 'description', 'about') || onboarding.description;
  const cents = record?.starting_price_cents ?? record?.from_price_cents;
  const savedPrice = textOf(record, 'from_price') || (typeof cents === 'number' ? String(cents / 100) : onboarding.fromPrice);
  const [editedCity, setCity] = useState<string>();
  const [editedStory, setDescription] = useState<string>();
  const [editedPrice, setFromPrice] = useState<string>();
  const [editedPhoto, setPhoto] = useState<string>();
  const [editedHeader, setHeader] = useState<string>();
  const city = editedCity ?? savedCity;
  const description = editedStory ?? savedStory;
  const fromPrice = editedPrice ?? savedPrice;
  const photo = editedPhoto ?? savedLogo;
  const header = editedHeader ?? savedHeader;
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const busy = picking || accountState.isLoading || updateState.isLoading || uploadImagesState.isLoading || deleteImageState.isLoading;
  const businessChanged = [editedProfileName, editedCompany, editedCity, editedStory, editedPrice].some((value) => value !== undefined);

  const changeImage = async (kind: 'logo' | 'header', action: 'pick' | 'remove') => {
    if (busy) return;
    const change = kind === 'logo' ? setPhoto : setHeader;
    setError('');
    if (action === 'remove') return change('');
    setPicking(true);
    try {
      const image = await pickVendorImage(kind, ui('Allow photo access in Settings, then try again.'));
      if (image) change(image.dataUri);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui('Could not open your gallery. Try again.'));
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    if (API_ENABLED && !enabled) {
      setError(ui('Complete provider onboarding before editing your business profile.'));
      return;
    }
    setAttempted(true);
    setError('');
    if (phoneError || emailError) {
      scroll.current?.scrollTo({ y: Math.max(0, contactTop.current - 8), animated: true });
      return;
    }
    if (enabled && (phoneChanged || emailChanged) && !String(session.accountId ?? '').trim()) {
      setError(ui('Your account ID is not loaded yet. Sign in again, then retry saving.'));
      return;
    }
    if (businessChanged && !profileName.trim()) {
      setError(ui('Enter a public profile name.'));
      return;
    }

    const changes = {
      ...(emailChanged ? { email: cleanEmail } : {}),
      ...(phoneChanged ? { phone: cleanPhone } : {}),
    };
    if (enabled) {
      try {
        if (businessChanged) {
          const cents = Math.round(Number(fromPrice.replace(',', '.')) * 100);
          await updateVendorProfile({
            name: profileName.trim(),
            business_name: company.trim() || undefined,
            city: city.trim() || undefined,
            story: description.trim() || undefined,
            from_price: fromPrice.trim() || undefined,
            from_price_cents: Number.isFinite(cents) && cents > 0 ? cents : undefined,
          }).unwrap();
        }
        if (photo && photo !== savedLogo && photo.startsWith('data:')) {
          await uploadVendorImages({ logo: photo }).unwrap();
        } else if (!photo && savedLogo) {
          await deleteVendorImage({ type: 'logo' }).unwrap();
        }
        if (headerCustom && header && header !== savedHeader && header.startsWith('data:')) {
          await uploadVendorImages({ header_image: header }).unwrap();
        } else if (headerCustom && !header && savedHeader) {
          await deleteVendorImage({ type: 'header_image' }).unwrap();
        }
        if (emailChanged || phoneChanged) {
          await updateMe({ id: session.accountId, ...changes }).unwrap();
        }
      } catch (failure) {
        const message =
          failure && typeof failure === 'object' && 'message' in failure && typeof (failure as { message: unknown }).message === 'string'
            ? (failure as { message: string }).message
            : ui('Could not save your profile. Please try again.');
        setError(message);
        return;
      }
    }

    const contactPatch = {
      ...changes,
      ...(phoneChanged ? { phoneVerified: false } : {}),
      ...(emailChanged ? { emailVerified: false } : {}),
    };
    if (emailChanged || phoneChanged) hydrate({ session: contactPatch });
    patchOnboarding({
      ...contactPatch,
      profileName: profileName.trim(),
      company: company.trim(),
      city: city.trim(),
      description: description.trim(),
      fromPrice: fromPrice.trim(),
      profileImageUri: photo,
    });
    router.back();
  };

  return (
    <Screen
      liftFooter={false}
      scrollRef={scroll}
      loading={enabled && (profileQuery.isLoading || onboardingQuery.isLoading)}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error" body={error} /> : null}
          <Button label={tx('Save changes')} loading={busy} onPress={() => void save()} style={styles.save} />
        </View>
      }
      refreshing={(profileQuery.isFetching && !profileQuery.isLoading) || (imagesQuery.isFetching && !imagesQuery.isLoading)}
      onRefresh={enabled ? () => { void profileQuery.refetch(); void imagesQuery.refetch(); void onboardingQuery.refetch(); } : undefined}
      header={<Header title={tx('Edit profile')} subtitle={t({ en: 'Contact and business details', nl: 'Contact- en bedrijfsgegevens' })} back />}>
      <VendorIdentity
        header={header}
        logo={photo}
        name={profileName}
        company={company}
        city={city}
        disabled={busy}
        headerEditable={headerCustom}
        onChange={changeImage}
      />

      <Card style={styles.form}>
        <VendorImagesPanel galleryOnly enabled={enabled && !busy} fallback={record} />
      </Card>

      <View onLayout={(event) => { contactTop.current = event.nativeEvent.layout.y; }}>
        <Card style={styles.form}>
          <Text style={[styles.sectionTitle, { fontSize: type.sectionTitle }]}>{t({ en: 'Contact details', nl: 'Contactgegevens' })}</Text>
          <Input label={t({ en: 'Mobile number', nl: 'Mobiel nummer' })} value={phone}
            onChangeText={(value) => { setPhone(value); setError(''); }} editable={!busy}
            keyboardType="phone-pad" placeholder="+31 6 12345678" rightIcon="phone" error={attempted ? phoneError : undefined} />
          <Input label={t({ en: 'Email', nl: 'E-mailadres' })} value={email}
            onChangeText={(value) => { setEmail(value); setError(''); }} editable={!busy}
            keyboardType="email-address" autoCapitalize="none" placeholder="name@example.com" rightIcon="mail" error={attempted ? emailError : undefined} />
          <Text style={[styles.hint, { fontSize: type.small }]}>{t({ en: 'These details also update your account.', nl: 'Deze gegevens worden ook in je account bijgewerkt.' })}</Text>
        </Card>
      </View>

      <Card style={styles.form}>
        <Text style={[styles.sectionTitle, { fontSize: type.sectionTitle }]}>{ui('Business details')}</Text>
        <Input label={tx('Public profile name')} required value={profileName} onChangeText={setProfileName} placeholder={tx('Name customers will see')} autoCapitalize="words" />
        <Input label={tx('Business name')} value={company} onChangeText={setCompany} placeholder={tx('Your business name')} autoCapitalize="words" />
        <Input label={tx('City')} value={city} onChangeText={setCity} placeholder={tx('Your city')} autoCapitalize="words" />
        <Input label={tx('Profile description')} value={description} onChangeText={setDescription} placeholder={tx('Tell customers about your catering')} multiline />
        <Input label={tx('Starting price per guest (€)')} value={fromPrice} onChangeText={setFromPrice} placeholder={tx('e.g. 25')} keyboardType="decimal-pad" />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8, paddingVertical: 8 },
  hint: { color: palette.muted, lineHeight: 19 },
  form: { gap: 13 },
  sectionTitle: { color: palette.ink, fontWeight: '800', marginBottom: 2 },
  save: { minHeight: 54, marginTop: 2 },
});
