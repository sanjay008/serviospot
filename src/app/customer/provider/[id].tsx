import { usePackageText } from '@/localization/usePackageText';
import { Card } from '@/flow2/components/Card';
import { VendorGallery } from '@/flow2/components/VendorGallery';
import { parseVendorImages } from '@/api/vendorImages';
import { packageImageUrl, packageMoney, packagePriceOptions, packagePriceType } from '@/flow2/data/packages';
import { usePackageOptions } from '@/flow2/data/usePackageOptions';
import { currentLanguage } from '@/localization/i18n';
import { useUiText } from '@/localization/useUiText';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
    API_ENABLED,
    useDeleteFavoriteMutation,
    useGetConversationsQuery,
    useGetFavoritesQuery,
    useGetOfferingQuery,
    useGetProviderDetailsQuery,
    useGetProviderOfferingsQuery,
    useGetProviderReviewsQuery,
    useSaveFavoriteMutation,
    useStartConversationMutation,
} from '@/api';
import { recordOf, rowsOf, textOf } from '@/api/mappers';
import { flagTrue, goldMemberOf, planFeaturesOf, SERVICE_GROUP_LABELS, stringList } from '@/payments/planFeatures';
import { apiMediaUri } from '@/api/media';
import type { ApiRecord } from '@/api/types';
import { Button } from '@/flow2/components/Button';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius } from '@/flow2/constants/theme';
import { currentAppOptions, useAppOptions } from '@/flow2/data/appOptions';
import { cuisineOfferLabels, cuisineOfferSummary, providerOfferOf } from '@/flow2/data/providerOffer';
import { dishLabel, enabledItems, foodCategories, profileDishGroups } from '@/flow2/data/vendorDishes';
import { dateLong, money } from '@/flow2/data/format';
import { optionText } from '@/flow2/data/options';
import type { Lang } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { useLoginGate } from '@/hooks/use-login-gate';
import { useResponsive } from '@/hooks/use-responsive';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

const COVER_KEYS = ['header_image', 'header'];
const LOGO_KEYS = ['logo', 'photo', 'profile_photo', 'profile_image'];
const FOOD_FALLBACK = require('../../../../assets/images/welcome-scene.png');

type Fact = { label: string; value: string };

export default function ProviderDetailScreen() {
  const ui = useUiText();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { lang, resetDraft, patchDraft, t } = useApp();
  const lists = useAppOptions();
  const tx = (en: string) => t({ en, nl: en });
  const { session, restored } = useSession();
  const { requireLogin, gate } = useLoginGate();
  const type = useType();
  const insets = useSafeAreaInsets();
  const { gutter, width, isCompact, isTablet } = useResponsive();
  const frameWidth = Math.min(width, 960);
  const signedIn = API_ENABLED && restored && session.signedIn && session.mode === 'customer';
  const detailsQuery = useGetProviderDetailsQuery(id, { skip: !API_ENABLED || !id, refetchOnMountOrArgChange: true });
  const detailsReady = recordOf(detailsQuery.currentData, 'provider', 'vendor', 'provider_details', 'details');
  const loadedFeatures = planFeaturesOf(detailsReady, detailsQuery.currentData);
  const profileHidden = flagTrue(detailsReady?.profile_hidden);
  const offeringsQuery = useGetProviderOfferingsQuery(id, { skip: !API_ENABLED || !id || (loadedFeatures.present && !loadedFeatures.packagesEnabled) });
  const reviewsQuery = useGetProviderReviewsQuery(id, { skip: !API_ENABLED || !id || !detailsReady || profileHidden || (loadedFeatures.present && !loadedFeatures.reviewsEnabled) });
  const favoritesQuery = useGetFavoritesQuery(undefined, { skip: !signedIn || !detailsReady || profileHidden });
  const conversationsQuery = useGetConversationsQuery(undefined, { skip: !signedIn });
  const [saveFavorite, saveFavoriteState] = useSaveFavoriteMutation();
  const [startConversation, startChatState] = useStartConversationMutation();
  const [chatError, setChatError] = useState('');
  const [deleteFavorite, deleteFavoriteState] = useDeleteFavoriteMutation();
  const provider = recordOf(detailsQuery.currentData, 'provider', 'vendor', 'provider_details', 'details');
  const offerings = rowsOf(offeringsQuery.data).filter((item) => item.is_active !== false && item.active !== false);
  const reviews = rowsOf(reviewsQuery.data);
  const favorite = useMemo(() => {
    const rows = rowsOf(favoritesQuery.data);
    return rows.find((row) => {
      const typeName = textOf(row, 'type', 'favorite_type');
      const target = String(row.target_id ?? row.provider_id ?? row.id ?? '');
      const nested = row.provider && typeof row.provider === 'object' ? String((row.provider as ApiRecord).id ?? '') : '';
      return (typeName === 'provider' || !typeName) && (target === id || nested === id);
    });
  }, [favoritesQuery.data, id]);
  const favoriteId = favorite ? String(favorite.favorite_id ?? favorite.id ?? '') : '';
  const [failedLogoId, setFailedLogoId] = useState('');
  const name = present(textOf(provider, 'business_name', 'provider_name', 'vendor_name', 'name', 'title'));
  const loading = detailsQuery.isLoading || offeringsQuery.isLoading || reviewsQuery.isLoading;
  const refreshing = (detailsQuery.isFetching || offeringsQuery.isFetching || reviewsQuery.isFetching || favoritesQuery.isFetching) && !loading;
  const heroHeight = (isCompact ? 128 : isTablet ? 168 : 144) + insets.top;
  const city = present(textOf(provider, 'city', 'service_city'));
  const offer = provider ? providerOfferOf(provider, lists.cuisineRegions) : null;
  const dishGroups = provider ? profileDishGroups(provider).filter((group) => enabledItems(group).length) : [];
  const dishTypes = foodCategories(lists.dishTypes);
  const labelFrom = (code: string, options: { value: string; label: { nl: string; en: string; ar?: string } }[]) => {
    const match = options.find((item) => item.value.trim().toLowerCase() === code.trim().toLowerCase());
    return match ? optionText(match.label, lang) : prettyLabel(code);
  };
  const deliveryLabel = offer?.fulfilments.length
    ? offer.fulfilments.map((code) => labelFrom(code, lists.fulfilments)).join(', ')
    : undefined;

  const toggleFavorite = () => {
    if (!signedIn || !id) return;
    if (favoriteId) void deleteFavorite(favoriteId);
    else void saveFavorite({ type: 'provider', id });
  };

  const requestProposal = () => {
    requireLogin(`/customer/request?providerId=${encodeURIComponent(id)}`, () => {
      resetDraft();
      patchDraft({ providerId: id });
      router.push({ pathname: '/customer/request', params: { providerId: id, fresh: String(Date.now()) } });
    });
  };

  const openChat = () => {
    if (!detailsReady || !loadedFeatures.chatEnabled || !id) return;
    requireLogin(`/customer/provider/${id}`, () => {
      void (async () => {
        setChatError('');
        const existing = rowsOf(conversationsQuery.data).find((row) => String(row.provider_id ?? row.vendor_id ?? '') === id);
        const existingId = existing ? String(existing.conversation_id ?? existing.id ?? '') : '';
        if (existingId) {
          router.push(`/customer/(tabs)/chat?conversation=${encodeURIComponent(existingId)}` as never);
          return;
        }
        try {
          const reply = await startConversation({ provider_id: id }).unwrap();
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

  const footer = (
    <View style={styles.footerActions}>
      <Button label={tx('Request a proposal')} onPress={requestProposal} />
      {detailsReady && loadedFeatures.chatEnabled ? (
        <Button label={ui('CHAT')} variant="outline" onPress={openChat} loading={startChatState.isLoading} />
      ) : null}
      {chatError ? <Notice tone="error" body={chatError} /> : null}
    </View>
  );

  if (!API_ENABLED) {
    return (
      <Screen header={<Header title={tx('Caterer')} back />}>
        <EmptyState icon="store" title={tx('API unavailable')} body={tx('Connect to the API to load provider details.')} />
      </Screen>
    );
  }
  if (!loading && !provider) {
    const missing = detailsQuery.isError && 'status' in detailsQuery.error && Number(detailsQuery.error.status) === 404;
    return (
      <Screen header={<Header title={tx('Caterer')} back />}>
        <EmptyState
          icon="store"
          title={missing ? ui('Caterer unavailable') : detailsQuery.isError ? ui('Could not load provider') : ui('Not found')}
          body={missing ? ui('This caterer profile is not available.') : detailsQuery.isError ? ui('The provider details could not be loaded from the server. Pull down to retry.') : ui('The server returned no provider details.')}
          action={ui('Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  if (provider && flagTrue(provider.profile_hidden) && !flagTrue(provider.offers_while_hidden)) {
    return (
      <Screen header={<Header title={tx('Caterer')} back />}>
        <EmptyState
          icon="store"
          title={ui('Caterer unavailable')}
          body={ui('This caterer profile is not available.')}
          action={ui('Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  if (provider && flagTrue(provider.profile_hidden)) {
    return (
      <Screen
        canvas={palette.bg}
        loading={offeringsQuery.isLoading}
        refreshing={offeringsQuery.isFetching && !offeringsQuery.isLoading}
        onRefresh={() => {
          refetchStarted(detailsQuery);
          refetchStarted(offeringsQuery);
        }}
        header={<Header title={name || tx('Caterer')} back />}
        footer={footer}>
        {gate}
        <Card>
          {name ? <Text style={[styles.providerName, { fontSize: type.pageTitle }]}>{name}</Text> : null}
          {city ? <Text style={[styles.metaText, { fontSize: type.small }]}>{city}</Text> : null}
          <Text style={[styles.description, { fontSize: type.small, lineHeight: type.small + 6 }]}>{ui('This caterer hid their public profile. Packages are still available.')}</Text>
        </Card>
        {deliveryLabel ? <FactList title={tx('Service')} facts={[{ label: ui('Delivery'), value: deliveryLabel }]} /> : null}
        {offer?.offersFood ? (
          <CuisineCard
            title={tx('Cuisine')}
            items={cuisineOfferLabels(offer, lists.cuisineRegions, (label) => optionText(label, lang))}
            empty={tx('Cuisine')}
          />
        ) : null}
        {offer?.offersFood ? (
          <DishMenu
            title={tx('Dishes')}
            groups={dishGroups}
            types={dishTypes}
            lang={lang}
            empty={ui('This caterer has not published dishes yet.')}
          />
        ) : null}
        {offer?.offersDrinks ? (
          <ReadList title={tx('Drinks')} items={offer.drinkOfferings.map((code) => labelFrom(code, lists.drinkOfferings))} empty={tx('Drinks')} />
        ) : null}
        {offer?.serviceOfferings.length ? (
          <ReadList title={tx('Services')} items={offer.serviceOfferings.map((code) => labelFrom(code, lists.serviceOfferings))} empty={tx('Services')} />
        ) : null}
        {offer?.rentalItems.length ? (
          <ReadList title={tx('Rentals')} items={offer.rentalItems.map((code) => labelFrom(code, lists.rentalItems))} empty={tx('Rentals')} />
        ) : null}
        {offeringsQuery.isError ? (
          <EmptyState title={tx('Could not load offerings')} body={tx('Refresh to try loading the provider’s packages again.')} />
        ) : offerings.length ? (
          offerings.map((offering, index) => (
            <OfferingCard key={String(offering.offering_id ?? offering.id ?? index)} offering={offering} lang={lang} wide={isTablet} />
          ))
        ) : (
          <EmptyState icon="box" title={tx('Packages')} body={ui('No packages are available yet.')} />
        )}
      </Screen>
    );
  }

  const details = detailsQuery.currentData;
  const planFeatures = planFeaturesOf(provider, details);
  const brandImages = parseVendorImages(provider, details);
  const gallery = brandImages.gallery ?? [];
  const header = brandImages.header_image || (provider ? imagesOf(provider, COVER_KEYS)[0] : undefined);
  const covers = header ? [header] : [];
  const logo = brandImages.logo || brandImages.photo || (provider ? imagesOf(provider, LOGO_KEYS)[0] : undefined);
  const showLogoImage = !!logo && failedLogoId !== id;
  const description = present(textOf(provider, 'description', 'story', 'about', 'short_description', 'intro'));
  const serviceGroups = stringList(provider?.services).map((code) => SERVICE_GROUP_LABELS[code] ? ui(SERVICE_GROUP_LABELS[code]) : code.replaceAll('_', ' '));
  const premium = goldMemberOf(provider, details);
  const reviewsOn = planFeatures.present ? planFeatures.reviewsEnabled : provider != null && ('rating' in provider || 'average_rating' in provider || 'review_count' in provider);
  const packagesOn = planFeatures.present ? planFeatures.packagesEnabled : true;
  const reviewCount = reviewsOn ? (numberOf(provider, 'review_count', 'reviews_count', 'total_reviews') ?? 0) : 0;
  const serverRating = reviewsOn ? numberOf(provider, 'rating', 'average_rating', 'avg_rating') : undefined;
  const rating = reviewsOn && reviewCount > 0 && serverRating && serverRating > 0 ? serverRating : undefined;
  const minGuests = positiveNumber(provider, 'min_guests', 'minimum_guests');
  const maxGuests = positiveNumber(provider, 'max_guests', 'maximum_guests', 'max_capacity');
  const radius = positiveNumber(provider, 'radius_km');
  const startingPrice = priceOf(provider, lang);
  const verification = verificationOf(provider);
  const guestLabel = minGuests && maxGuests ? `${minGuests}–${maxGuests} ${ui('guests')}` : minGuests ? `${ui('From')} ${minGuests} ${ui('guests')}` : maxGuests ? `${ui('Up to')} ${maxGuests} ${ui('guests')}` : undefined;
  const serviceFacts: Fact[] = [];
  if (guestLabel) serviceFacts.push({ label: ui('Guests'), value: guestLabel });
  if (startingPrice) serviceFacts.push({ label: ui('Starting price'), value: `${startingPrice} ${ui('per guest')}` });
  if (city) serviceFacts.push({ label: ui('City'), value: city });
  if (radius) serviceFacts.push({ label: ui('Service area'), value: `${radius} km` });
  const offerFacts = provider ? offerFactsFromProvider(provider, lang) : [];
  if (deliveryLabel) {
    serviceFacts.push({
      label: ui('Delivery'),
      value: deliveryLabel,
    });
  }

  return (
    <Screen
      canvas={palette.bg}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => {
        refetchStarted(detailsQuery);
        refetchStarted(offeringsQuery);
        refetchStarted(reviewsQuery);
        refetchStarted(favoritesQuery);
      }}
      style={styles.canvas}
      safeTop={false}
      footer={footer}>
      {gate}
      {provider ? (
        <View style={styles.page}>
          <View style={[styles.hero, { height: heroHeight }]}>
            <HeroMedia uris={covers} width={frameWidth} height={heroHeight} label={name ? `${name} catering` : ui('Catering photo')} />
            <View pointerEvents="none" style={[styles.heroScrim, { height: insets.top + 56 }]} />
            <View style={[styles.heroActions, { top: insets.top + 8 }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={ui('Back')} onPress={() => router.back()} style={styles.heroButton}>
                <Icon name="back" color={palette.ink} size={18} />
              </Pressable>
              {signedIn ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={favoriteId ? ui('Remove favorite') : ui('Save favorite')}
                  disabled={saveFavoriteState.isLoading || deleteFavoriteState.isLoading}
                  onPress={toggleFavorite}
                  style={styles.heroButton}>
                  <Icon name="heart" color={favoriteId ? palette.danger : palette.ink} size={18} filled={!!favoriteId} />
                </Pressable>
              ) : <View />}
            </View>
          </View>

          <View style={[styles.sheet, premium && styles.goldSheet, { marginHorizontal: gutter, marginTop: -42, paddingTop: isCompact ? 52 : 58 }]}>
            <LogoMark uri={showLogoImage ? logo : undefined} compact={isCompact} onError={() => setFailedLogoId(id)} />
            <View style={styles.nameRow}>
              {name ? <Text style={[styles.providerName, { fontSize: type.pageTitle }]}>{name}</Text> : <View />}
              {premium ? <Text style={[styles.premiumBadge, { fontSize: type.small }]}>{ui('Gold Member')}</Text> : null}
            </View>
            <View style={styles.identityRow}>
              {city ? (
                <View style={styles.metaLine}>
                  <Icon name="pin" color={palette.accent} size={12} />
                  <Text style={[styles.metaText, { fontSize: type.small }]}>{city}</Text>
                </View>
              ) : null}
              {rating !== undefined ? (
                <View style={styles.ratingPill}>
                  <Icon name="star" color={palette.accent} size={12} filled />
                  <Text style={[styles.ratingText, { fontSize: type.small }]}>{formatRating(rating)}</Text>
                  <Text style={[styles.reviewCount, { fontSize: type.small }]}>{reviewCount === 1 ? ui('1 review') : `${reviewCount} ${ui('reviews')}`}</Text>
                </View>
              ) : reviewCount > 0 ? (
                <Text style={[styles.reviewCount, { fontSize: type.small }]}>{reviewCount === 1 ? ui('1 review') : `${reviewCount} ${ui('reviews')}`}</Text>
              ) : null}
            </View>
            {verification ? (
              <View style={[styles.verifyBadge, { backgroundColor: verification.bg }]}>
                <Icon name="verified" color={verification.color} size={12} />
                <Text style={[styles.verifyText, { color: verification.color, fontSize: type.small }]}>{ui(verification.label)}</Text>
              </View>
            ) : null}
            {description ? <Text style={[styles.description, { fontSize: type.small, lineHeight: type.small + 6 }]}>{description}</Text> : null}
          </View>

          <View style={[styles.sections, { paddingHorizontal: gutter }]}>
            {gallery.length > 0 && (
              <Card>
                <VendorGallery key={id} images={gallery} outlined />
              </Card>
            )}
            {serviceFacts.length ? <FactList title={tx('Service')} facts={serviceFacts} /> : null}
            {serviceGroups.length ? <FactList title={tx('Services')} facts={serviceGroups.map((value) => ({ label: tx('Service'), value }))} /> : null}
            {offer?.offersFood ? (
              <CuisineCard
                title={tx('Cuisine')}
                items={cuisineOfferLabels(offer, lists.cuisineRegions, (label) => optionText(label, lang))}
                empty={tx('Cuisine')}
              />
            ) : null}
            {offer?.offersFood ? (
              <DishMenu
                title={tx('Dishes')}
                groups={dishGroups}
                types={dishTypes}
                lang={lang}
                empty={ui('This caterer has not published dishes yet.')}
              />
            ) : null}
            {offer?.offersDrinks ? (
              <ReadList title={tx('Drinks')} items={offer.drinkOfferings.map((code) => labelFrom(code, lists.drinkOfferings))} empty={tx('Drinks')} />
            ) : null}
            {offer?.serviceOfferings.length ? (
              <ReadList title={tx('Services')} items={offer.serviceOfferings.map((code) => labelFrom(code, lists.serviceOfferings))} empty={tx('Services')} />
            ) : null}
            {offer?.rentalItems.length ? (
              <ReadList title={tx('Rentals')} items={offer.rentalItems.map((code) => labelFrom(code, lists.rentalItems))} empty={tx('Rentals')} />
            ) : null}
            {!offer?.offersFood && !offer?.offersDrinks && !offer?.serviceOfferings.length && !offer?.rentalItems.length && offerFacts.length ? (
              <FactList title={tx('What they offer')} facts={offerFacts} />
            ) : null}
          </View>

          {packagesOn && (offeringsQuery.isError || offerings.length) ? (
            <View style={{ paddingHorizontal: gutter, gap: 12 }}>
              <SectionHeading title={tx('Packages')} count={offerings.length} />
              {offeringsQuery.isError ? (
                <EmptyState title={tx('Could not load offerings')} body={tx('Refresh to try loading the provider’s packages again.')} />
              ) : (
                offerings.map((offering, index) => (
                  <OfferingCard key={String(offering.offering_id ?? offering.id ?? index)} offering={offering} lang={lang} wide={isTablet} />
                ))
              )}
            </View>
          ) : null}

          {reviewsOn ? (
          <View style={[styles.block, { paddingHorizontal: gutter }]}>
            <SectionHeading title={tx('Reviews')} count={reviewCount} />
            {rating !== undefined ? (
              <View style={styles.reviewSummary}>
                <Text style={[styles.summaryScore, { fontSize: type.sectionTitle }]}>{formatRating(rating)}</Text>
                <View style={styles.summaryCopy}>
                  <View style={styles.starRow}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <Icon key={index} name="star" color={index < Math.round(rating) ? palette.accent : palette.lineStrong} size={16} filled={index < Math.round(rating)} />
                    ))}
                  </View>
                  <Text style={[styles.summaryMeta, { fontSize: type.small }]}>{reviewCount === 1 ? ui('1 review') : `${reviewCount} ${ui('reviews')}`}</Text>
                </View>
              </View>
            ) : null}
            {reviewsQuery.isError ? (
              <EmptyState title={tx('Could not load reviews')} body={tx('Refresh to try loading reviews again.')} />
            ) : reviews.length ? (
              reviews.map((review, index) => <ReviewCard key={String(review.review_id ?? review.id ?? index)} review={review} lang={lang} />)
            ) : (
              <View style={styles.emptyReviews}>
                <View style={styles.emptyIcon}>
                  <Icon name="star" color={palette.accent} size={18} />
                </View>
                <View style={styles.emptyCopy}>
                  <Text style={[styles.emptyReviewsTitle, { fontSize: type.small }]}>{ui('No reviews yet')}</Text>
                  <Text style={[styles.emptyReviewsBody, { fontSize: type.small, lineHeight: type.small + 5 }]}>{ui('Customers have not left a review for this caterer.')}</Text>
                </View>
              </View>
            )}
          </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

function HeroMedia({ uris, width, height, label }: { uris: string[]; width: number; height: number; label: string }) {
  const ui = useUiText();
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const visible = uris.filter((uri) => !hidden[uri]);
  if (!visible.length) {
    return <Image source={FOOD_FALLBACK} style={{ width, height }} contentFit="cover" accessibilityLabel={ui('Catering kitchen')} />;
  }
  return (
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width, height }}>
      {visible.map((uri, index) => (
        <Image
          key={`${uri}-${index}`}
          source={{ uri }}
          style={{ width, height }}
          contentFit="cover"
          transition={180}
          accessibilityLabel={`${label} ${index + 1}`}
          onError={() => setHidden((current) => ({ ...current, [uri]: true }))}
        />
      ))}
    </ScrollView>
  );
}

function LogoMark({ uri, compact, onError }: { uri?: string; compact: boolean; onError: () => void }) {
  const ui = useUiText();
  const size = compact ? 72 : 84;
  return (
    <View style={[styles.logoWrap, { width: size, height: size, borderRadius: size / 2, top: -size / 2 }]}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size - 8, height: size - 8, borderRadius: size }} contentFit="contain" accessibilityLabel={ui('Caterer logo')} onError={onError} />
      ) : (
        <Icon name="food" color={palette.accentDark} size={28} />
      )}
    </View>
  );
}

function SectionTitle({ title }: { title: string }) {
  const type = useType();
  return <Text style={[styles.sectionCardTitle, { fontSize: type.cardTitle, lineHeight: type.cardTitle + 4 }]}>{title}</Text>;
}

function CuisineCard({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  const type = useType();
  return (
    <View style={styles.readCard}>
      <SectionTitle title={title} />
      {items.length ? (
        <View style={styles.cuisineChips}>
          {items.map((item) => (
            <View key={item} style={styles.cuisineChip}>
              <Text style={[styles.cuisineChipText, { fontSize: type.caption, lineHeight: type.caption + 4 }]}>{item}</Text>
            </View>
          ))}
        </View>
      ) : <Text style={[styles.readEmpty, { fontSize: type.small }]}>{empty}</Text>}
    </View>
  );
}

function DishMenu({
  title,
  groups,
  types,
  lang,
  empty,
}: {
  title: string;
  groups: ReturnType<typeof profileDishGroups>;
  types: ReturnType<typeof foodCategories>;
  lang: Lang;
  empty: string;
}) {
  const type = useType();
  return (
    <View style={styles.readCard}>
      <SectionTitle title={title} />
      {groups.length ? groups.map((group) => {
        const setup = types.find((item) => item.code === group.type_code);
        const items = enabledItems(group);
        return (
          <View key={group.type_code} style={styles.dishGroup}>
            <View style={styles.dishGroupHead}>
              <Text style={[styles.dishGroupTitle, { fontSize: type.secondary, lineHeight: type.secondary + 4 }]}>{setup ? dishLabel(setup.label, lang) : prettyLabel(group.type_code)}</Text>
              <Text style={[styles.dishGroupCount, { fontSize: type.micro }]}>{items.length}</Text>
            </View>
            {items.map((item) => (
              <View key={item.name} style={styles.dishRow}>
                <View style={styles.dishBullet} />
                <Text style={[styles.dishName, { fontSize: type.secondary, lineHeight: type.secondary + 5 }]}>{item.name}</Text>
              </View>
            ))}
          </View>
        );
      }) : <Text style={[styles.readEmpty, { fontSize: type.small }]}>{empty}</Text>}
    </View>
  );
}

function ReadList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  const type = useType();
  return (
    <View style={styles.readCard}>
      <SectionTitle title={title} />
      {items.length ? items.map((item) => (
        <View key={item} style={styles.dishRow}>
          <View style={styles.dishBullet} />
          <Text style={[styles.dishName, { fontSize: type.secondary, lineHeight: type.secondary + 5 }]}>{item}</Text>
        </View>
      )) : <Text style={[styles.readEmpty, { fontSize: type.small }]}>{empty}</Text>}
    </View>
  );
}

function FactList({ title, facts }: { title: string; facts: Fact[] }) {
  const ui = useUiText();
  const type = useType();
  return (
    <View style={styles.factCard}>
      <SectionTitle title={title} />
      {facts.map((fact, index) => (
        <View key={`${fact.label}-${fact.value}-${index}`} style={[styles.factRow, index > 0 && styles.factDivider]}>
          <Text style={[styles.factLabel, { fontSize: type.small }]}>{ui(fact.label)}</Text>
          <Text style={[styles.factValue, { fontSize: type.small, lineHeight: type.small + 5 }]}>{fact.value}</Text>
        </View>
      ))}
    </View>
  );
}

function OfferingCard({ offering, lang, wide }: { offering: ApiRecord; lang: Lang; wide: boolean }) {
  const ui = usePackageText();
  const type = useType();
  const [imageFailed, setImageFailed] = useState(false);
  const { categoryFor, capabilities, diet: dietary, labels } = usePackageOptions();
  const offeringId = String(offering.offering_id ?? offering.id ?? '');
  const detailQuery = useGetOfferingQuery(offeringId, { skip: !API_ENABLED || !offeringId });
  const detail = recordOf(detailQuery.currentData, 'offering') ?? {};
  const row = { ...offering, ...detail };
  const title = present(textOf(row, 'title', 'name', 'offering_name', 'package_name'));
  const image = packageImageUrl({ image: textOf(row, 'image'), photo: textOf(row, 'photo') });
  const showImage = !!image && !imageFailed;
  const amount = priceValue(row);
  const unit = prettyUnit(textOf(row, 'price_type', 'price_unit', 'unit'));
  const categoryCode = textOf(row, 'category', 'category_name', 'cuisine') ?? '';
  const group = categoryFor(categoryCode);
  const category = group?.label ?? categoryCode;
  const description = present(textOf(row, 'description', 'details', 'package_description'));
  const parsed = row.number_of_guests != null && !/^Serves \d+ people\. Includes:/i.test(description ?? '')
    ? { body: description, includes: [] } : splitDescription(description);
  const included = listOf(row, 'dishes', 'included', 'items', 'contents');
  const extras = included.length ? included : parsed.includes;
  const diet = [
    ...listOf(row, 'capabilities').map(code => labels(capabilities, code)),
    ...listOf(row, 'diet', 'dietary', 'allergens').map(code => labels(dietary, code)),
  ];
  const serves = servesLabel(row, ui);

  if (row.is_active === false || (!title && !parsed.body && !amount)) return null;

  return (
    <View style={[styles.offeringCard, wide && styles.offeringCardWide]}>
      {showImage ? (
        <Image
          source={{ uri: image }}
          contentFit="cover"
          transition={180}
          style={wide ? styles.offeringImageWide : styles.offeringImage}
          accessibilityLabel={title ?? ui('Package image')}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <View style={[wide ? styles.offeringImageWide : styles.offeringImage, styles.offeringImageFallback]}>
          <Icon name="box" color={palette.accentDark} size={28} />
        </View>
      )}
      <View style={styles.offeringContent}>
        <View style={styles.offeringTitleRow}>
          <View style={styles.offeringHeading}>
            {category ? <Text style={[styles.category, { fontSize: type.micro }]}>{category}</Text> : null}
            {title ? <Text style={[styles.offeringTitle, { fontSize: type.cardTitle, lineHeight: type.cardTitle + 4 }]}>{title}</Text> : null}
          </View>
          {amount ? (
            <View style={styles.priceBadge}>
              <Text style={[styles.offeringPrice, { fontSize: type.cardTitle }]}>{packageMoney(amount.value * 100, row.currency, lang)}</Text>
              {unit ? <Text style={[styles.priceUnit, { fontSize: type.micro }]}>{ui(unit)}</Text> : null}
            </View>
          ) : null}
        </View>
        {serves ? (
          <View style={styles.metaLine}>
            <Icon name="people" color={palette.accent} size={14} />
            <Text style={[styles.servesText, { fontSize: type.small }]}>{serves}</Text>
          </View>
        ) : null}
        {diet.length ? (
          <View style={styles.tags}>
            {diet.map((item, index) => (
              <View key={index} style={styles.dietChip}>
                <Text style={[styles.dietText, { fontSize: type.small }]}>{item}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {detailQuery.isLoading ? <Text style={styles.description}>{ui('Loading…')}</Text> : null}
        {detailQuery.isError ? <Pressable onPress={() => refetchStarted(detailQuery)}><Text style={styles.description}>{ui('Could not load package details. Tap to retry.')}</Text></Pressable> : null}
        {parsed.body && !(serves && /^Serves (\d+) people$/i.test(parsed.body)) ? <Text style={[styles.description, { fontSize: type.secondary, lineHeight: type.secondary + 6 }]}>{parsed.body.replace(/^Serves (\d+) people$/i, (_, count: string) => ui('Serves {count}', { count }))}</Text> : null}
        {extras.length ? (
          <View style={styles.includedBlock}>
            <Text style={[styles.blockLabel, { fontSize: type.micro }]}>{group?.title ?? ui('Included')}</Text>
            <View style={styles.tags}>
              {extras.map((item) => (
                <View key={item} style={styles.menuChip}>
                  <Text style={[styles.menuChipText, { fontSize: type.small }]}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ReviewCard({ review, lang }: { review: ApiRecord; lang: Lang }) {
  const ui = useUiText();
  const type = useType();
  const author = present(textOf(review, 'customer_name', 'reviewer_name', 'author', 'name'));
  const rating = numberOf(review, 'rating', 'overall', 'score');
  const date = reviewDate(present(textOf(review, 'created_at', 'review_date', 'date')), lang);
  const body = present(textOf(review, 'body', 'comment', 'review', 'text'));
  const reply = present(textOf(review, 'vendor_response', 'response'));
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHead}>
        <View style={styles.reviewIdentity}>
          {author ? <Text style={[styles.reviewAuthor, { fontSize: type.cardTitle }]} numberOfLines={1}>{author}</Text> : null}
          {date ? <Text style={[styles.reviewDate, { fontSize: type.small }]}>{date}</Text> : null}
        </View>
        {rating !== undefined ? (
          <View style={styles.ratingPill}>
            <Icon name="star" color={palette.accent} size={13} filled />
            <Text style={[styles.ratingText, { fontSize: type.small }]}>{formatRating(rating)}</Text>
          </View>
        ) : null}
      </View>
      {body ? <Text style={[styles.description, { fontSize: type.secondary, lineHeight: type.secondary + 7 }]}>{body}</Text> : null}
      {reply ? <Text style={[styles.reviewReply, { fontSize: type.small, lineHeight: type.small + 5 }]}>{ui('Caterer:')} {reply}</Text> : null}
    </View>
  );
}

function verificationOf(provider: ApiRecord | null) {
  if (!provider) return null;
  const status = String(provider.verification_status ?? provider.kvk_state ?? provider.kvk_status ?? '').trim().toLowerCase();
  if (provider.verified === true || status === 'verified' || status === 'approved') {
    return { label: 'Verified caterer', color: palette.mintDark, bg: palette.mint };
  }
  if (status === 'pending' || status === 'in_review' || status === 'submitted' || status === 'processing') {
    return { label: 'Verification pending', color: palette.accentDark, bg: palette.accentSoft };
  }
  if (status === 'rejected' || status === 'failed' || status === 'declined') {
    return { label: 'Verification rejected', color: palette.danger, bg: palette.dangerSoft };
  }
  if (status === 'none' || status === 'unverified' || provider.verified === false) {
    return { label: 'Not verified', color: palette.muted, bg: palette.well };
  }
  if (status) return { label: prettyLabel(status), color: palette.muted, bg: palette.well };
  return { label: 'Not verified', color: palette.muted, bg: palette.well };
}

function formatRating(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function reviewDate(value: string | undefined, lang: Lang) {
  if (!value) return undefined;
  const day = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return dateLong(day, lang);
  return value;
}

function servesLabel(record: ApiRecord, ui: ReturnType<typeof useUiText>) {
  const min = positiveNumber(record, 'min_guests', 'minimum_guests');
  const max = positiveNumber(record, 'number_of_guests', 'max_guests', 'maximum_guests', 'serves', 'guest_count', 'people');
  if (min && max) return `${min}–${max} ${ui('guests')}`;
  if (max) return ui('Serves {count}', { count: max });
  if (min) return `${ui('From')} ${min} ${ui('guests')}`;
  return undefined;
}

function SectionHeading({ title, count }: { title: string; count: number }) {
  const type = useType();
  return (
    <View style={styles.sectionHeading}>
      <Text style={[styles.sectionTitle, { fontSize: type.cardTitle }]}>{title}</Text>
      <Text style={[styles.sectionCount, { fontSize: type.small }]}>{count}</Text>
    </View>
  );
}

const OFFER_DEPARTMENTS: { label: string; codes: string[] }[] = [
  { label: 'Food', codes: ['food', 'warm', 'dessert', 'desserts', 'snacks'] },
  { label: 'Drinks', codes: ['drinks'] },
  { label: 'Decoration', codes: ['decoration'] },
  { label: 'Tableware', codes: ['realware', 'ware', 'gear'] },
  { label: 'Diet', codes: ['vegetarian', 'vegan', 'halal'] },
  { label: 'Staff', codes: ['staff'] },
  { label: 'Equipment', codes: ['equipment'] },
];

function offerFactsFromProvider(provider: ApiRecord, lang: Lang): Fact[] {
  const lists = currentAppOptions();
  const offer = providerOfferOf(provider, lists.cuisineRegions);
  const facts: Fact[] = [];
  const labelFrom = (code: string, options: { value: string; label: { nl: string; en: string; ar?: string } }[]) => {
    const match = options.find((item) => item.value.trim().toLowerCase() === code.trim().toLowerCase());
    return match ? optionText(match.label, lang) : prettyLabel(code);
  };
  if (offer.offersFood) {
    const cuisine = cuisineOfferSummary(offer, lists.cuisineRegions, (label) => optionText(label, lang));
    facts.push({ label: 'Food', value: cuisine || 'Food / buffet' });
  }
  if (offer.offersDrinks) {
    facts.push({
      label: 'Drinks',
      value: offer.drinkOfferings.length ? offer.drinkOfferings.map((code) => labelFrom(code, lists.drinkOfferings)).join(', ') : 'Drinks',
    });
  }
  if (offer.serviceOfferings.length) {
    facts.push({ label: 'Service', value: offer.serviceOfferings.map((code) => labelFrom(code, lists.serviceOfferings)).join(', ') });
  } else if (offer.offersStaff) {
    facts.push({ label: 'Staff', value: 'Staff' });
  }
  if (offer.rentalItems.length) {
    facts.push({ label: 'Rentals', value: offer.rentalItems.map((code) => labelFrom(code, lists.rentalItems)).join(', ') });
  }
  if (facts.length) return facts;
  return offerDepartments(listOf(provider, 'categories', 'cuisines', 'cuisine_types'), lang);
}

function offerDepartments(codes: string[], lang: Lang): Fact[] {
  const used = new Set<string>();
  const facts: Fact[] = [];
  const take = (accepted: Set<string>) => codes.filter((code) => {
    const key = code.trim().toLowerCase();
    if (!accepted.has(key) || used.has(key)) return false;
    used.add(key);
    return true;
  });
  for (const department of OFFER_DEPARTMENTS) {
    const items = take(new Set(department.codes));
    if (items.length) facts.push({ label: department.label, value: items.map((item) => choiceLabel(item, lang)).join(', ') });
  }
  const other = codes.filter((code) => !used.has(code.trim().toLowerCase()));
  if (other.length) facts.push({ label: 'Other', value: other.map((item) => choiceLabel(item, lang)).join(', ') });
  return facts;
}

function choiceLabel(code: string, lang: Lang) {
  const key = code.trim().toLowerCase();
  const lists = currentAppOptions();
  const match = [...lists.capabilities, ...lists.offeringCategories, ...lists.cuisines, ...lists.snacks]
    .find((item) => item.value.trim().toLowerCase() === key);
  if (match) return optionText(match.label, lang);
  return prettyLabel(code);
}

function refetchStarted(query: { isUninitialized: boolean; refetch: () => unknown }) {
  if (query.isUninitialized) return;
  void query.refetch();
}

function present(value?: string | null) {
  if (!value) return undefined;
  const clean = value.trim();
  if (!clean || clean === '0' || clean.toLowerCase() === 'none' || clean.toLowerCase() === 'null') return undefined;
  return clean;
}

function prettyLabel(value?: string) {
  if (!value) return '';
  const key = value.trim().toLowerCase().replaceAll(' ', '_');
  const match = currentAppOptions().offeringCategories.find((item) => item.value === key || item.value === value.trim());
  if (match) return optionText(match.label, currentLanguage());
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function prettyUnit(value?: string) {
  if (!value) return undefined;
  const unit = packagePriceType(value);
  const option = packagePriceOptions.find(item => item.value === unit);
  if (option) return option.label;
  return prettyLabel(unit);
}

function splitDescription(value?: string) {
  if (!value) return { body: undefined as string | undefined, includes: [] as string[] };
  const match = value.match(/includes?:\s*(.+)$/i);
  if (!match) return { body: value, includes: [] };
  const body = value.slice(0, match.index).replace(/[.\s]+$/, '').trim();
  const includes = match[1].split(/,|·|;/).map((item) => item.trim()).filter(Boolean);
  return { body: body || undefined, includes };
}

function displayable(uri: string) {
  if (/^https?:\/\/[^/\s]+\/data:/i.test(uri)) return false;
  if (/^data:/i.test(uri) && uri.length < 500) return false;
  return true;
}

function imagesOf(record: ApiRecord, keys = [...COVER_KEYS, ...LOGO_KEYS]) {
  const images: string[] = [];
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      const normalized = apiMediaUri(value);
      if (normalized && displayable(normalized)) images.push(normalized);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      const uri = textOf(value as ApiRecord, 'url', 'photo', 'photo_url', 'image', 'image_url', 'path');
      if (uri) {
        const normalized = apiMediaUri(uri);
        if (normalized && displayable(normalized)) images.push(normalized);
      }
    } else if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === 'string' && entry.trim()) {
          const normalized = apiMediaUri(entry);
          if (normalized && displayable(normalized)) images.push(normalized);
        } else if (entry && typeof entry === 'object') {
          const uri = textOf(entry as ApiRecord, 'url', 'photo', 'photo_url', 'image', 'image_url', 'path');
          if (uri) {
            const normalized = apiMediaUri(uri);
            if (normalized && displayable(normalized)) images.push(normalized);
          }
        }
      }
    }
  }
  return [...new Set(images)];
}

function listOf(record: ApiRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value) && value.length) {
      return value
        .map((item) => (typeof item === 'string' ? item : item && typeof item === 'object' ? textOf(item as ApiRecord, 'name', 'title', 'label') ?? '' : ''))
        .map((item) => item.trim())
        .filter(Boolean);
    }
    if (typeof value === 'string' && value.trim()) return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function numberOf(record: ApiRecord | null, ...keys: string[]) {
  if (!record) return undefined;
  for (const key of keys) {
    const value = Number(record[key]);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return undefined;
}

function positiveNumber(record: ApiRecord | null, ...keys: string[]) {
  const value = numberOf(record, ...keys);
  return value && value > 0 ? value : undefined;
}

function priceValue(record: ApiRecord): { value: number } | undefined {
  for (const key of ['price_cents', 'starting_price_cents', 'total_cents']) {
    const value = Number(record[key]);
    if (Number.isFinite(value) && value > 0) return { value: value / 100 };
  }
  for (const key of ['price', 'starting_price', 'amount', 'total']) {
    const value = Number(record[key]);
    if (Number.isFinite(value) && value > 0) return { value };
  }
  return undefined;
}

function priceOf(record: ApiRecord | null, lang: Lang) {
  if (!record) return undefined;
  const price = priceValue(record);
  return price ? money(price.value, lang) : undefined;
}

const styles = StyleSheet.create({
  canvas: { paddingHorizontal: 0, paddingTop: 0, backgroundColor: palette.bg, flexGrow: 1 },
  page: { gap: 16, paddingBottom: 8 },
  sections: { gap: 14 },
  readCard: { gap: 12, padding: 16, borderRadius: radius.xl, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  readEmpty: { color: palette.muted, fontWeight: '600' },
  sectionCardTitle: { color: palette.ink, fontWeight: '800' },
  cuisineChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cuisineChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.full, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentMid },
  cuisineChipText: { color: palette.accentDark, fontWeight: '700' },
  dishGroup: { gap: 8, padding: 12, borderRadius: radius.lg, backgroundColor: palette.well },
  dishGroupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dishGroupTitle: { flex: 1, color: palette.accentDark, fontWeight: '800' },
  dishGroupCount: { minWidth: 24, textAlign: 'center', paddingHorizontal: 7, paddingVertical: 3, overflow: 'hidden', borderRadius: radius.full, backgroundColor: palette.surface, color: palette.accentDark, fontWeight: '800' },
  dishRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dishBullet: { width: 7, height: 7, borderRadius: 4, marginTop: 6, backgroundColor: palette.accent },
  dishName: { flex: 1, color: palette.ink, fontWeight: '600' },
  block: { gap: 12 },
  hero: { backgroundColor: palette.well, overflow: 'hidden' },
  heroScrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: 'rgba(31, 26, 51, 0.28)' },
  heroActions: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  heroButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  logoWrap: {
    position: 'absolute',
    left: 16,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.white,
    borderWidth: 3,
    borderColor: palette.accent,
    overflow: 'hidden',
  },
  sheet: {
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderRadius: radius.xl,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    overflow: 'visible',
    zIndex: 1,
  },
  goldSheet: { borderWidth: 2, borderColor: palette.goldMember },
  footerActions: { gap: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  providerName: { flex: 1, letterSpacing: -0.7, color: palette.ink, fontWeight: '700' },
  premiumBadge: { color: palette.white, fontWeight: '800', backgroundColor: palette.goldMember, overflow: 'hidden', borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 5 },
  identityRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: palette.inkSecondary, fontWeight: '600' },
  ratingPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full, backgroundColor: palette.accentSoft },
  ratingText: { color: palette.ink, fontWeight: '800' },
  reviewCount: { color: palette.inkSecondary, fontWeight: '600' },
  verifyBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full },
  verifyText: { fontWeight: '700' },
  description: { color: palette.inkSecondary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  factCard: { gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6, borderRadius: radius.xl, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  factRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingVertical: 9 },
  factDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  factLabel: { flex: 0.9, color: palette.muted, fontWeight: '600' },
  factValue: { flex: 1.1, color: palette.ink, fontWeight: '600', textAlign: 'right' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { flex: 1, marginEnd: 8, color: palette.ink, fontWeight: '700' },
  sectionCount: { minWidth: 28, textAlign: 'center', paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden', borderRadius: radius.full, backgroundColor: palette.accentSoft, color: palette.accentDark, fontWeight: '800' },
  offeringCard: { overflow: 'hidden', borderRadius: radius.xl, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface },
  offeringCardWide: { flexDirection: 'row' },
  offeringImage: { width: '100%', height: 176, backgroundColor: palette.well },
  offeringImageWide: { width: 230, height: '100%', minHeight: 180, backgroundColor: palette.well },
  offeringImageFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft },
  offeringContent: { flex: 1, padding: 14, gap: 10 },
  offeringTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  offeringHeading: { flex: 1, gap: 4 },
  offeringTitle: { color: palette.ink, fontWeight: '800' },
  priceBadge: { flexShrink: 0, maxWidth: '48%', alignItems: 'flex-end', paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.lg, backgroundColor: palette.accentSoft },
  offeringPrice: { color: palette.accentDark, fontWeight: '800', textAlign: 'right' },
  priceUnit: { color: palette.muted, fontWeight: '700', marginTop: 2, textAlign: 'right' },
  category: { color: palette.accentDark, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  servesText: { color: palette.muted, fontWeight: '600' },
  blockLabel: { color: palette.muted, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  includedBlock: { gap: 8 },
  menuChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: palette.well, borderWidth: 1, borderColor: palette.line },
  menuChipText: { color: palette.ink, fontWeight: '600' },
  dietChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: palette.accentSoft },
  dietText: { color: palette.accentDark, fontWeight: '700' },
  reviewSummary: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  summaryScore: { color: palette.ink, fontWeight: '800', letterSpacing: -0.8 },
  summaryCopy: { flex: 1, gap: 4 },
  starRow: { flexDirection: 'row', gap: 3 },
  summaryMeta: { color: palette.inkSecondary, fontWeight: '600' },
  emptyReviews: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: radius.xl, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  emptyIcon: { width: 42, height: 42, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft },
  emptyCopy: { flex: 1, gap: 3 },
  emptyReviewsTitle: { color: palette.ink, fontWeight: '800' },
  emptyReviewsBody: { color: palette.muted },
  reviewCard: { padding: 16, gap: 8, borderRadius: radius.xl, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  reviewHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  reviewIdentity: { flex: 1, gap: 2 },
  reviewAuthor: { color: palette.ink, fontWeight: '800' },
  reviewReply: { color: palette.inkSecondary, fontWeight: '600' },
  reviewDate: { color: palette.muted, fontWeight: '600' },
});
