import { FloatingBarHeight } from '@/hooks/use-tab-bar-style';
import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { useContext, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useDeleteFavoriteMutation, useGetBannersQuery, useGetFavoritesQuery, useGetProvidersQuery, useSaveFavoriteMutation, useSearchProvidersAnyQuery } from '@/api';
import { rowsOf, textOf } from '@/api/mappers';
import { apiMediaUri } from '@/api/media';
import type { ApiRecord } from '@/api/types';
import { CatererCard, type CatererCardModel } from '@/components/CatererCard';
import { euro } from '@/data/format';
import type { Lang } from '@/flow2/data/types';
import { BannerSlider } from '@/flow2/components/BannerSlider';
import { Button } from '@/flow2/components/Button';
import { CustomerDiscoveryBar } from '@/flow2/components/CustomerDiscoveryBar';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { bannerSizeOf, bannerSlidesOf } from '@/flow2/data/banners';
import { HomeFilterSheet } from '@/flow2/components/HomeFilterSheet';
import { b, optionText } from '@/flow2/data/options';
import { useCustomerDiscovery } from '@/flow2/data/useCustomerDiscovery';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { goldMemberOf } from '@/payments/planFeatures';
import { useApp as useSession } from '@/state/store';

export default function CustomerHomeScreen() {
  const ui = useUiText();
  const tabHeight = useContext(FloatingBarHeight);
  const { t, lang } = useApp();
  const { session, restored } = useSession();
  const discovery = useCustomerDiscovery();
  const enabled = API_ENABLED && discovery.focused && restored && (!session.signedIn || session.mode === 'customer');
  const signedIn = enabled && session.signedIn;
  const type = useType();
  const favoritesOnly = signedIn && discovery.savedFilter.favoritesOnly;
  const searchQuery = useSearchProvidersAnyQuery(discovery.searchBodies, { skip: !enabled || favoritesOnly || !discovery.hasActiveFilters, refetchOnMountOrArgChange: true });
  const providersQuery = useGetProvidersQuery(undefined, { skip: !enabled || favoritesOnly || discovery.hasActiveFilters, refetchOnMountOrArgChange: true });
  const resultsQuery = discovery.hasActiveFilters && !favoritesOnly ? searchQuery : providersQuery;
  const bannersQuery = useGetBannersQuery('home', { skip: !enabled, refetchOnMountOrArgChange: true });
  const banners = useMemo(() => {
    const dedicated = bannerSlidesOf(bannersQuery.data, 'home');
    if (dedicated.length || bannersQuery.isSuccess) return dedicated;
    return bannerSlidesOf(resultsQuery.data, 'home');
  }, [bannersQuery.data, bannersQuery.isSuccess, resultsQuery.data]);
  const { cuisineRegions } = useAppOptions();
  const labels = useMemo(() => new Map(cuisineRegions.flatMap((region) =>
    region.cuisines.map((item) => [item.value, optionText(item.label, lang)] as const)
  )), [cuisineRegions, lang]);
  const favoritesQuery = useGetFavoritesQuery(undefined, { skip: !signedIn, refetchOnMountOrArgChange: true });
  const isLoading = favoritesOnly
    ? favoritesQuery.isLoading || (favoritesQuery.isFetching && favoritesQuery.data == null) || (API_ENABLED && (!restored || (signedIn && favoritesQuery.isUninitialized)))
    : resultsQuery.isLoading || (resultsQuery.isFetching && resultsQuery.data == null) || (API_ENABLED && (!restored || (enabled && resultsQuery.isUninitialized)));
  const isFetching = favoritesOnly ? favoritesQuery.isFetching : resultsQuery.isFetching;
  const [saveFavorite, saveState] = useSaveFavoriteMutation();
  const [deleteFavorite, deleteState] = useDeleteFavoriteMutation();
  const [favoriteError, setFavoriteError] = useState('');
  const favoriteByProvider = useMemo(() => favoriteIds(rowsOf(favoritesQuery.data)), [favoritesQuery.data]);

  const filtered = useMemo(() => {
    const rows = favoritesOnly ? favoriteProviderRows(rowsOf(favoritesQuery.data)) : rowsOf(resultsQuery.data);
    const query = discovery.query.trim().toLowerCase();
    return rows
      .map((row) => mapProvider(row, lang, labels))
      .filter((provider) => provider.id && (!query || provider.name.toLowerCase().includes(query)));
  }, [discovery.query, favoritesOnly, favoritesQuery.data, labels, lang, resultsQuery.data]);

  const toggleFavorite = async (providerId: string) => {
    if (!signedIn) return;
    if (!favoritesQuery.isSuccess) {
      setFavoriteError(t(b('Favorieten zijn nog niet geladen.', 'Favorites are still loading.')));
      return;
    }
    setFavoriteError('');
    try {
      const favoriteId = favoriteByProvider.get(providerId);
      if (favoriteId) await deleteFavorite(favoriteId).unwrap();
      else await saveFavorite({ type: 'provider', id: providerId }).unwrap();
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : t(b('Favoriet kon niet worden opgeslagen.', 'Could not update this favorite.'));
      setFavoriteError(message);
    }
  };

  return (
    <Screen scroll={false} bottomInset={0} canvas={palette.bg} loading={isLoading} style={styles.screen}>
      <CustomerDiscoveryBar
        query={discovery.query}
        onQuery={discovery.setQuery}
        filtersActive={discovery.filtersActive}
        onFilter={() => discovery.setFilterOpen(true)}
      />

      <HomeFilterSheet
        visible={discovery.filterOpen}
        onClose={() => discovery.setFilterOpen(false)}
        onSaved={discovery.setSavedFilter}
      />

      {favoriteError ? <Notice tone="error" body={favoriteError} /> : null}

      {!API_ENABLED ? <EmptyState title={ui('API unavailable')} body={ui('Enable the backend API to load caterers.')} /> : (favoritesOnly ? favoritesQuery.isError && !favoritesQuery.isFetching && favoritesQuery.data == null : resultsQuery.isError && !resultsQuery.isFetching && resultsQuery.data == null) ? (
        <View style={styles.loadError}><EmptyState title={t(b('Cateraars laden niet', 'Could not load caterers'))} body={t(b('De server kon de cateraars niet laden. Probeer opnieuw.', 'The server could not load caterers. Please try again.'))} /><Button label={t(b('Opnieuw proberen', 'Try again'))} variant="secondary" onPress={() => { void (favoritesOnly ? favoritesQuery.refetch() : resultsQuery.refetch()); }} /></View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={{ paddingBottom: tabHeight + spacing.sm }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={(isFetching || bannersQuery.isFetching) && !isLoading} onRefresh={enabled ? () => { void resultsQuery.refetch(); void bannersQuery.refetch(); discovery.refreshFilters(); if (signedIn) void favoritesQuery.refetch(); } : undefined} tintColor={palette.accent} colors={[palette.accent]} />}
          ListHeaderComponent={
            <View>
              <BannerSlider
                banners={banners}
                size={bannerSizeOf(bannersQuery.data)}
                onPressProvider={(providerId) => router.push(`/customer/provider/${providerId}` as never)}
              />
              <View style={styles.resultsHeading}>
                <Text style={[styles.resultsTitle, { fontSize: type.cardTitle, lineHeight: type.cardTitle + 4 }]}>{t(b('Beschikbare cateraars', 'Available caterers'))}</Text>
                <Text style={[styles.count, { fontSize: type.small }]}>{filtered.length}</Text>
              </View>
            </View>
          }
          ListEmptyComponent={<EmptyState
            title={t(b('Geen cateraars gevonden', 'No caterers found'))}
            body={favoritesOnly ? t(b('Je hebt nog geen favoriete cateraars.', 'You have no favorite caterers yet.')) : t(b('Pas je zoekopdracht of filters aan.', 'Try changing your search or filters.'))}
            action={discovery.hasActiveFilters ? t(b('Wis filters', 'Clear filters')) : undefined}
            onAction={discovery.hasActiveFilters ? discovery.clearFilters : undefined}
          />}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => {
            const favoriteId = favoriteByProvider.get(item.id);
            const model: CatererCardModel = { ...item, favorite: favoritesQuery.isSuccess ? Boolean(favoriteId) : item.favorite, favoriteBusy: saveState.isLoading || deleteState.isLoading };
            return (
              <CatererCard
                caterer={model}
                onPress={() => router.push(`/customer/provider/${item.id}` as never)}
                onFavorite={signedIn ? () => { void toggleFavorite(item.id); } : undefined}
              />
            );
          }}
        />
      )}
    </Screen>
  );
}

function specialtiesOf(row: ApiRecord, lang: Lang, labels: Map<string, string>) {
  for (const field of ['cuisines', 'cuisine_types', 'cuisine', 'categories', 'category_name']) {
    const raw = row[field];
    const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
    const names = items.map((item) => {
      const value = typeof item === 'string' ? item : item && typeof item === 'object'
        ? textOf(item, `label_${lang}`, 'label', 'name', 'title', 'code') : '';
      const key = present(value);
      if (!key || !/\p{L}/u.test(key) || /^[{[]/.test(key)) return '';
      return labels.get(key) || key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
    }).filter(Boolean);
    if (names.length) return [...new Set(names)].slice(0, 2).join(' · ');
  }
}

function mapProvider(row: ApiRecord, lang: Lang, labels: Map<string, string>): CatererCardModel {
  const logo = media(textOf(row, 'logo'));
  const photo = media(textOf(row, 'photo'));
  const cents = centsOf(row, 'from_price_cents') ?? centsOf(row, 'starting_price_cents');
  const count = Number(row.review_count);
  return {
    id: String(row.provider_id ?? row.id ?? ''),
    name: providerName(row) || (lang === 'nl' ? 'Cateraar' : lang === 'ar' ? 'متعهد طعام' : 'Caterer'),
    city: present(textOf(row, 'city')),
    specialties: specialtiesOf(row, lang, labels),
    image: logo || photo,
    imageKind: logo ? 'logo' : photo ? 'photo' : undefined,
    reviewCount: Number.isFinite(count) && count > 0 ? count : 0,
    rating: positiveDecimal(row.average_rating ?? row.avg_rating ?? row.rating),
    verified: row.verified === true || row.verified === 1 || row.verified === '1' || row.verified === 'true',
    price: cents == null ? undefined : formatCents(cents, present(textOf(row, 'currency')), lang),
    guests: guestRange(row, lang),
    favorite: row.is_favorite === true || row.is_favorite === 1 || row.is_favorite === '1' || row.is_favorite === 'true',
    distanceKm: distanceOf(row.distance_km),
    premium: goldMemberOf(row),
    services: servicesOf(row, lang),
  };
}

function servicesOf(row: ApiRecord, lang: Lang) {
  const raw = row.services;
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const names = items.map((item) => {
    const value = typeof item === 'string' ? item : item && typeof item === 'object'
      ? textOf(item, `label_${lang}`, 'label', 'name', 'title', 'code') : '';
    const key = present(value);
    if (!key) return '';
    return key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
  }).filter(Boolean);
  return names.length ? [...new Set(names)].join(' · ') : undefined;
}

function distanceOf(value: unknown) {
  if (value == null || value === '') return undefined;
  const km = Number(value);
  return Number.isFinite(km) && km >= 0 ? km : undefined;
}

function favoriteProviderRows(rows: ApiRecord[]) {
  return rows.flatMap((row) => {
    const typeName = textOf(row, 'type', 'favorite_type');
    if (typeName && typeName !== 'provider') return [];
    const nested = row.provider && typeof row.provider === 'object' ? row.provider as ApiRecord : row;
    return [nested];
  });
}

function favoriteIds(rows: ApiRecord[]) {
  const map = new Map<string, string>();
  rows.forEach((row) => {
    const typeName = textOf(row, 'type', 'favorite_type');
    if (typeName && typeName !== 'provider') return;
    const providerId = String(row.target_id ?? row.provider_id ?? (row.provider && typeof row.provider === 'object' ? (row.provider as ApiRecord).id ?? '' : ''));
    const favoriteId = String(row.favorite_id ?? row.id ?? '');
    if (providerId && favoriteId) map.set(providerId, favoriteId);
  });
  return map;
}

function present(value?: string | null) {
  if (!value) return undefined;
  const clean = value.trim();
  if (!clean || clean.toLowerCase() === 'null') return undefined;
  return clean;
}

function providerName(row: ApiRecord) {
  const candidate = present(textOf(row, 'business_name', 'display_name', 'name'));
  if (!candidate || candidate.includes('@') || /^[+\d\s().-]{7,}$/.test(candidate)) return undefined;
  return candidate;
}

function media(value?: string) {
  const uri = apiMediaUri(present(value));
  if (!uri || /^https?:\/\/[^/\s]+\/data:/i.test(uri)) return undefined;
  return uri;
}

function centsOf(row: ApiRecord, key: string) {
  if (!(key in row) || row[key] == null || row[key] === '') return null;
  const value = Number(row[key]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function formatCents(cents: number, currency: string | undefined, lang: Lang) {
  const code = (currency || 'EUR').toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || code === 'EUR') return euro(cents);
  return new Intl.NumberFormat(lang === 'nl' ? 'nl-NL' : lang === 'ar' ? 'ar' : 'en-GB', { style: 'currency', currency: code }).format(cents / 100);
}

function guestRange(row: ApiRecord, lang: Lang) {
  const min = positive(row.min_guests);
  const max = positive(row.max_guests);
  const guests = lang === 'nl' ? 'gasten' : lang === 'ar' ? 'ضيوف' : 'guests';
  if (min && max) return `${min}–${max} ${guests}`;
  if (min) return lang === 'nl' ? `Minimaal ${min} ${guests}` : lang === 'ar' ? `${min} ${guests} على الأقل` : `Minimum ${min} ${guests}`;
  if (max) return lang === 'nl' ? `Tot ${max} ${guests}` : lang === 'ar' ? `حتى ${max} ${guests}` : `Up to ${max} ${guests}`;
  return undefined;
}

function positive(value: unknown) {
  if (value == null || value === '') return undefined;
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : undefined;
}

function positiveDecimal(value: unknown) {
  if (value == null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.sm, gap: spacing.sm },
  list: { flex: 1 },
  separator: { height: 10 },
  loadError: { gap: 12 },
  resultsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  resultsTitle: { color: palette.ink, fontWeight: '700', flex: 1, paddingRight: 10 },
  count: { color: palette.accentDark, fontWeight: '700', backgroundColor: palette.accentSoft, overflow: 'hidden', borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4 },
});
