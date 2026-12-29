import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useGetOfferingQuery, useGetProviderDetailsQuery } from '@/api';
import { recordOf, textOf } from '@/api/mappers';
import { apiMediaUri } from '@/api/media';
import type { VendorOffering } from '@/api/vendorApi';
import { Button } from '@/flow2/components/Button';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { OfferingSummaryCard } from '@/flow2/components/OfferingSummaryCard';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useApp } from '@/flow2/state/app';
import { useLoginGate } from '@/hooks/use-login-gate';
import { useType } from '@/hooks/use-type';
import { flagTrue } from '@/payments/planFeatures';

export default function CustomerPackageScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { t, resetDraft, patchDraft } = useApp();
  const type = useType();
  const { requireLogin, gate } = useLoginGate();
  const offeringQuery = useGetOfferingQuery(id, { skip: !API_ENABLED || !id, refetchOnMountOrArgChange: true });
  const offering = recordOf(offeringQuery.data, 'offering');
  const providerId = String(offering?.provider_id ?? offering?.vendor_id ?? '');
  const detailsQuery = useGetProviderDetailsQuery(providerId, { skip: !API_ENABLED || !providerId });
  const provider = recordOf(detailsQuery.data, 'provider', 'vendor', 'provider_details', 'details');
  const profileHidden = flagTrue(provider?.profile_hidden) || flagTrue(offering?.profile_hidden);
  const detailsBlocked = Boolean(providerId) && !detailsQuery.isLoading && (detailsQuery.isError || !provider || (flagTrue(provider?.profile_hidden) && !flagTrue(provider?.offers_while_hidden)));
  const [failed, setFailed] = useState(false);
  const image = media(textOf(offering, 'image', 'photo', 'cover'));
  const caterer = textOf(offering, 'business_name', 'provider_name', 'vendor_name') || textOf(provider, 'business_name', 'name', 'profile_name');
  const city = textOf(offering, 'city') || textOf(provider, 'city');
  const item = offering ? ({ ...offering, id: offering.offering_id ?? offering.id ?? id } as VendorOffering) : null;

  const requestProposal = () => {
    if (!providerId) return;
    requireLogin(`/customer/request?providerId=${encodeURIComponent(providerId)}`, () => {
      resetDraft();
      patchDraft({ providerId });
      router.push({ pathname: '/customer/request', params: { providerId, fresh: String(Date.now()) } });
    });
  };

  if (!API_ENABLED) {
    return (
      <Screen header={<Header title={t({ en: 'Package', nl: 'Pakket' })} back />}>
        <EmptyState title={t({ en: 'API unavailable', nl: 'API niet beschikbaar' })} body={t({ en: 'Connect to the API to load this package.', nl: 'Maak verbinding met de API om dit pakket te laden.' })} />
      </Screen>
    );
  }

  if (!offeringQuery.isLoading && (!item || offering?.is_active === false)) {
    return (
      <Screen header={<Header title={t({ en: 'Package', nl: 'Pakket' })} back />}>
        <EmptyState
          icon="box"
          title={t({ en: 'Package unavailable', nl: 'Pakket niet beschikbaar' })}
          body={t({ en: 'This package is not available for customers.', nl: 'Dit pakket is niet beschikbaar voor klanten.' })}
          action={t({ en: 'Back', nl: 'Terug' })}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      loading={offeringQuery.isLoading}
      header={<Header title={t({ en: 'Package', nl: 'Pakket' })} back />}
      footer={providerId && !detailsBlocked ? <Button label={t({ en: 'Request a proposal', nl: 'Offerte aanvragen' })} onPress={requestProposal} /> : undefined}>
      {gate}
      {image && !failed ? <Image source={{ uri: image }} style={styles.image} contentFit="cover" onError={() => setFailed(true)} /> : null}
      {caterer || city ? (
        <View style={styles.caterer}>
          {caterer ? <Text style={[styles.catererName, { fontSize: type.cardTitle }]}>{caterer}</Text> : null}
          {city ? <Text style={[styles.city, { fontSize: type.small }]}>{city}</Text> : null}
        </View>
      ) : null}
      {item ? <OfferingSummaryCard item={item} /> : null}
      {providerId && !profileHidden && provider ? (
        <Button label={t({ en: 'View caterer', nl: 'Bekijk cateraar' })} variant="secondary" onPress={() => router.push(`/customer/provider/${providerId}` as never)} />
      ) : null}
    </Screen>
  );
}

function media(value?: string) {
  const uri = apiMediaUri(value?.trim());
  if (!uri || /^https?:\/\/[^/\s]+\/data:/i.test(uri)) return undefined;
  return uri;
}

const styles = StyleSheet.create({
  image: { width: '100%', height: 180, borderRadius: 18, backgroundColor: palette.well },
  caterer: { gap: 2 },
  catererName: { color: palette.ink, fontWeight: '800' },
  city: { color: palette.muted, fontWeight: '600' },
});
