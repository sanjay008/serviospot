import { useAppDispatch } from '@/store';
import { requireOptionalNativeModule } from 'expo';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, getAuthToken, customerApi, useCollectDealMutation, useGetConversationsQuery, useGetOfferingQuery, useGetProviderDetailsQuery, useStartConversationMutation } from '@/api';
import { recordOf, rowsOf, textOf } from '@/api/mappers';
import type { VendorOffering } from '@/api/vendorApi';
import { Button } from '@/flow2/components/Button';
import { DateField } from '@/flow2/components/DateField';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { OfferingSummaryCard } from '@/flow2/components/OfferingSummaryCard';
import { Screen } from '@/flow2/components/Screen';
import { packageImageUrl } from '@/flow2/data/packages';
import { palette, radius } from '@/flow2/constants/theme';
import { FILTER_COPY } from '@/flow2/data/homeFilters';
import { useApp } from '@/flow2/state/app';
import { useLoginGate } from '@/hooks/use-login-gate';
import { useType } from '@/hooks/use-type';
import { usePackageText } from '@/localization/usePackageText';
import { flagTrue, planFeaturesOf } from '@/payments/planFeatures';
import { useApp as useSession } from '@/state/store';

export default function CustomerPackageScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const ui = usePackageText();
  const type = useType();
  const { session, restored } = useSession();
  const { requireLogin, gate } = useLoginGate();
  const signedIn = API_ENABLED && restored && session.signedIn && session.mode === 'customer';
  const offeringQuery = useGetOfferingQuery(id, { skip: !API_ENABLED || !id, refetchOnMountOrArgChange: true });
  const offering = recordOf(offeringQuery.data, 'offering');
  const providerId = String(offering?.provider_id ?? offering?.vendor_id ?? '');
  const detailsQuery = useGetProviderDetailsQuery(providerId, { skip: !API_ENABLED || !providerId });
  const conversationsQuery = useGetConversationsQuery(undefined, { skip: !signedIn });
  const [collectDeal, collectState] = useCollectDealMutation();
  const [startConversation, startChatState] = useStartConversationMutation();
  const provider = recordOf(detailsQuery.data, 'provider', 'vendor', 'provider_details', 'details');
  const features = planFeaturesOf(provider, detailsQuery.data, offering);
  const profileHidden = flagTrue(provider?.profile_hidden) || flagTrue(offering?.profile_hidden);
  const chatAllowed = Boolean(providerId) && features.chatEnabled;
  const [failed, setFailed] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const dispatch = useAppDispatch();
  const [collectedId, setCollectedId] = useState<string | null>(null);
  const [eventDate, setEventDate] = useState('');
  const [cityValue, setCityValue] = useState('');
  const [dateError, setDateError] = useState('');
  const [cityError, setCityError] = useState('');
  const [formError, setFormError] = useState('');
  const [chatError, setChatError] = useState('');
  const [locating, setLocating] = useState(false);
  const image = packageImageUrl({
    image: textOf(offering, 'image') || textOf(offeringQuery.data ?? null, 'image'),
    photo: textOf(offering, 'photo') || textOf(offeringQuery.data ?? null, 'photo'),
  });
  const caterer = textOf(offering, 'business_name', 'provider_name', 'vendor_name') || textOf(provider, 'business_name', 'name', 'profile_name');
  const city = textOf(offering, 'city') || textOf(provider, 'city');
  const item = offering ? ({ ...offering, id: offering.offering_id ?? offering.id ?? id } as VendorOffering) : null;
  const vendorName = caterer || ui('Vendor');

  const openCollect = () => {
    requireLogin(`/customer/package/${id}`, () => {
      setFormError('');
      setDateError('');
      setCityError('');
      setCityValue((current) => current || city || '');
      setCollectOpen(true);
    });
  };

  const locateCity = async () => {
    setCityError('');
    setLocating(true);
    try {
      if (!requireOptionalNativeModule('ExpoLocation')) {
        setCityError(t(FILTER_COPY.gpsFailed));
        return;
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setCityError(t(FILTER_COPY.gpsDenied));
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const places = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      const nextCity = places[0]?.city || places[0]?.subregion || places[0]?.region || '';
      if (!nextCity) {
        setCityError(t(FILTER_COPY.gpsFailed));
        return;
      }
      setCityValue(nextCity);
    } catch {
      setCityError(t(FILTER_COPY.gpsFailed));
    } finally {
      setLocating(false);
    }
  };

  const sendCollect = async () => {
    const missingDate = !/^\d{4}-\d{2}-\d{2}$/.test(eventDate);
    const missingCity = !cityValue.trim();
    setDateError(missingDate ? ui('Enter the event date.') : '');
    setCityError(missingCity ? ui('Enter the event city.') : '');
    if (!signedIn || collectState.isLoading || missingDate || missingCity || !providerId) return;
    setFormError('');
    try {
      const fields = {
        offering_id: id,
        provider_id: providerId,
        event_date: eventDate,
        city: cityValue.trim(),
      };
      const token = getAuthToken();
      const reply = await collectDeal(fields).unwrap();
      if (token !== getAuthToken()) return;
      setCollectedId(reply.package_request_id);
      setCollectOpen(false);
      dispatch(customerApi.util.updateQueryData('getRequests', undefined, rows => {
        if (!rows.some(row => row.package_request_id === reply.package_request_id)) rows.unshift(reply);
      }));
      // Refresh even when the Requests tab has no active subscription.
      const pending = dispatch(customerApi.util.getRunningQueryThunk('getRequests', undefined));
      void Promise.resolve(pending).then(() => {
        if (token === getAuthToken()) {
          void dispatch(customerApi.endpoints.getRequests.initiate(undefined, { forceRefetch: true, subscribe: false }));
        }
      });
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
        ? cause.message
        : ui('Could not send this deal request. Try again.');
      setFormError(message);
    }
  };

  const openChat = () => {
    if (!chatAllowed || !providerId) return;
    requireLogin(`/customer/package/${id}`, () => {
      void (async () => {
        setChatError('');
        const existing = rowsOf(conversationsQuery.data).find((row) => String(row.provider_id ?? row.vendor_id ?? '') === providerId);
        const existingId = existing ? String(existing.conversation_id ?? existing.id ?? '') : '';
        if (existingId) {
          router.push(`/customer/(tabs)/chat?conversation=${encodeURIComponent(existingId)}` as never);
          return;
        }
        try {
          const reply = await startConversation({ provider_id: providerId, offering_id: id }).unwrap();
          const conversationId = String(reply.conversation_id ?? reply.id ?? recordOf(reply, 'conversation')?.conversation_id ?? recordOf(reply, 'conversation')?.id ?? '');
          if (!conversationId) throw new Error(ui('Could not open chat. Try again.'));
          router.push(`/customer/(tabs)/chat?conversation=${encodeURIComponent(conversationId)}` as never);
        } catch (cause) {
          const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
            ? cause.message
            : ui('Could not open chat. Try again.');
          setChatError(message);
        }
      })();
    });
  };

  if (!API_ENABLED) {
    return (
      <Screen header={<Header title={ui('Package')} back />}>
        <EmptyState title={ui('API unavailable')} body={ui('Connect to the API to load this package.')} />
      </Screen>
    );
  }

  if (!offeringQuery.isLoading && (!item || offering?.is_active === false)) {
    return (
      <Screen header={<Header title={ui('Package')} back />}>
        <EmptyState
          icon="box"
          title={ui('Package unavailable')}
          body={ui('This package is not available for customers.')}
          action={ui('Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      loading={offeringQuery.isLoading}
      header={<Header title={ui('Package')} back />}>
      {gate}
      {image && !failed ? (
        <Image source={{ uri: image }} style={styles.image} contentFit="cover" onError={() => setFailed(true)} />
      ) : (
        <View style={styles.imageFallback}><Icon name="box" color={palette.accentDark} size={28} /></View>
      )}
      {caterer || city ? (
        <View style={styles.caterer}>
          {caterer ? <Text style={[styles.catererName, { fontSize: type.cardTitle }]}>{caterer}</Text> : null}
          {city ? <Text style={[styles.city, { fontSize: type.small }]}>{city}</Text> : null}
        </View>
      ) : null}
      {item ? <OfferingSummaryCard item={item} showImage={false} /> : null}
      {providerId && !profileHidden && provider ? (
        <Button label={ui('View caterer')} variant="secondary" onPress={() => router.push(`/customer/provider/${providerId}` as never)} />
      ) : null}
      {providerId ? (
        <Button label={ui('Collect this deal')} onPress={openCollect} />
      ) : null}
      {chatAllowed ? (
        <Button
          label={ui('CHAT')}
          variant="outline"
          onPress={openChat}
          loading={startChatState.isLoading}
        />
      ) : null}
      {chatError ? <Notice tone="error" body={chatError} /> : null}

      <Modal visible={collectOpen} transparent animationType="fade" onRequestClose={() => setCollectOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCollectOpen(false)} />
          <View style={styles.dialog}>
            <DateField
              label={ui('Date')}
              value={eventDate}
              onChange={(value) => { setEventDate(value); if (value) setDateError(''); }}
              error={dateError}
              required
            />
            <View style={styles.cityBlock}>
              <Text style={[styles.cityLabel, { fontSize: type.label }]}>{ui('City')}<Text style={styles.required}> *</Text></Text>
              <View style={styles.cityRow}>
                <View style={styles.cityField}>
                  <Input
                    value={cityValue}
                    onChangeText={(value) => { setCityValue(value); if (value.trim()) setCityError(''); }}
                    error={cityError}
                    autoCapitalize="words"
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="GPS"
                  disabled={locating}
                  onPress={() => void locateCity()}
                  style={styles.gpsBtn}>
                  <Icon name="pin" size={16} color={palette.accentDark} />
                  <Text style={styles.gpsText}>{locating ? t(FILTER_COPY.locating) : 'GPS'}</Text>
                </Pressable>
              </View>
            </View>
            {formError ? <Notice tone="error" body={formError} /> : null}
            <Button label={ui('Send')} loading={collectState.isLoading} onPress={() => void sendCollect()} />
          </View>
        </View>
      </Modal>

      <Modal visible={!!collectedId} transparent animationType="fade" onRequestClose={() => setCollectedId(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCollectedId(null)} />
          <View style={styles.dialog}>
            <Text style={[styles.success, { fontSize: type.body }]}>
              {ui('Your request was sent to {vendor}. They will contact you as soon as possible.', { vendor: vendorName })}
            </Text>
            <Button label={ui('View package requests')} onPress={() => {
              setCollectedId(null);
              router.navigate({ pathname: '/customer/(tabs)/requests', params: { view: 'packages' } });
            }} />
            <Button label={ui('OK')} variant="secondary" onPress={() => setCollectedId(null)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: 180, borderRadius: radius.xl, backgroundColor: palette.well },
  imageFallback: { width: '100%', height: 180, borderRadius: radius.xl, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  caterer: { gap: 2 },
  catererName: { color: palette.ink, fontWeight: '800' },
  city: { color: palette.muted, fontWeight: '600' },
  cityBlock: { gap: 6 },
  cityLabel: { color: palette.ink, fontWeight: '700' },
  required: { color: palette.danger, fontWeight: '800' },
  cityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cityField: { flex: 1 },
  gpsBtn: {
    minHeight: 52,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.accentMid,
    backgroundColor: palette.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gpsText: { color: palette.accentDark, fontSize: 12, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: palette.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: palette.surface, borderRadius: radius.xl, padding: 18, gap: 12 },
  success: { color: palette.mintDark, fontWeight: '800', textAlign: 'center' },
});
