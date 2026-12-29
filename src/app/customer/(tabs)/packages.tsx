import { FloatingBarHeight } from '@/hooks/use-tab-bar-style';
import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useContext, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useGetPackagesQuery, useSearchPackagesQuery } from '@/api';
import { rowsOf, textOf } from '@/api/mappers';
import { apiMediaUri } from '@/api/media';
import type { ApiRecord } from '@/api/types';
import { Button } from '@/flow2/components/Button';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Icon } from '@/flow2/components/Icon';
import { Screen } from '@/flow2/components/Screen';
import { palette, spacing } from '@/flow2/constants/theme';
import { packageMoney } from '@/flow2/data/packages';
import { b } from '@/flow2/data/options';
import { useCustomerDiscovery } from '@/flow2/data/useCustomerDiscovery';
import { usePackageOptions } from '@/flow2/data/usePackageOptions';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

type PackageCard = {
  id: string;
  providerId: string;
  title: string;
  caterer: string;
  city?: string;
  image?: string;
  price?: string;
  priceUnit?: string;
  serves?: string;
  category?: string;
  dishes: string[];
  tags: string[];
  description?: string;
};

export default function CustomerPackagesScreen() {
  const ui = useUiText();
  const tabHeight = useContext(FloatingBarHeight);
  const { t, lang } = useApp();
  const { session, restored } = useSession();
  const type = useType();
  const discovery = useCustomerDiscovery();
  const { categories, capabilities, diet, labels } = usePackageOptions();
  const enabled = API_ENABLED && discovery.focused && restored && (!session.signedIn || session.mode === 'customer');
  const filterOn = discovery.filtersActive;
  const searchQuery = useSearchPackagesQuery(discovery.filters, { skip: !enabled || !filterOn, refetchOnMountOrArgChange: true });
  const packagesQuery = useGetPackagesQuery(undefined, { skip: !enabled || filterOn, refetchOnMountOrArgChange: true });
  const resultsQuery = filterOn ? searchQuery : packagesQuery;
  const isLoading = resultsQuery.isLoading || (API_ENABLED && (!restored || (enabled && resultsQuery.isUninitialized)));
  const packages = useMemo(
    () => rowsOf(resultsQuery.data)
      .filter((row) => row.is_active !== false && row.is_active !== 0 && row.is_active !== '0')
      .map((row) => mapPackage(row, lang, labels, categories, capabilities, diet))
      .filter((item) => item.id),
    [capabilities, categories, diet, labels, lang, resultsQuery.data],
  );

  return (
    <Screen scroll={false} bottomInset={0} canvas={palette.bg} loading={isLoading} style={styles.screen}>
      <View style={[market.hero, styles.header]}>
        <View style={styles.headerCopy}>
          <Text style={[styles.headerTitle, { fontSize: type.sectionTitle }]}>{t(b('Cateraar pakketten', 'Vendor packages'))}</Text>
          <Text style={[styles.headerSub, { fontSize: type.small }]}>{t(b('Pakketten van cateraars bij jou in de buurt', 'Packages from caterers near you'))}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(b('Profiel', 'Profile'))}
          onPress={() => router.push('/customer/account' as never)}
          style={styles.profileButton}>
          <Icon name="person" color={palette.ink} size={18} />
        </Pressable>
      </View>

      {!API_ENABLED ? <EmptyState title={ui('API unavailable')} body={ui('Enable the backend API to load packages.')} /> : resultsQuery.isError ? (
        <View style={styles.loadError}>
          <EmptyState title={t(b('Pakketten laden niet', 'Could not load packages'))} body={t(b('De server kon de pakketten niet laden. Probeer opnieuw.', 'The server could not load packages. Please try again.'))} />
          <Button label={t(b('Opnieuw proberen', 'Try again'))} variant="secondary" onPress={() => { void resultsQuery.refetch(); }} />
        </View>
      ) : (
        <FlatList
          data={packages}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={{ paddingBottom: tabHeight + spacing.sm }}
          refreshControl={<RefreshControl refreshing={resultsQuery.isFetching && !isLoading} onRefresh={enabled ? () => { void resultsQuery.refetch(); discovery.refreshFilters(); } : undefined} tintColor={palette.accent} colors={[palette.accent]} />}
          ListHeaderComponent={
            <View style={styles.resultsHeading}>
              <Text style={[styles.resultsTitle, { fontSize: type.cardTitle, lineHeight: type.cardTitle + 4 }]}>{t(b('Beschikbare pakketten', 'Available packages'))}</Text>
              <Text style={[styles.count, { fontSize: type.small }]}>{packages.length}</Text>
            </View>
          }
          ListEmptyComponent={<EmptyState
            icon="box"
            title={t(b('Geen pakketten gevonden', 'No packages found'))}
            body={filterOn
              ? t(b('Pas de filters op Home aan om andere pakketten te zien.', 'Change the Home filters to see other packages.'))
              : t(b('Er zijn nog geen pakketten beschikbaar.', 'No packages are available yet.'))}
          />}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <PackageOfferCard
              item={item}
              onPress={() => item.id ? router.push(`/customer/package/${item.id}` as never) : undefined}
            />
          )}
        />
      )}
    </Screen>
  );
}

function PackageOfferCard({ item, onPress }: { item: PackageCard; onPress: () => void }) {
  const type = useType();
  const [failed, setFailed] = useState(false);
  const showImage = !!item.image && !failed;
  const meta = [item.city, item.serves, item.category].filter(Boolean).join(' · ');
  const dishes = item.dishes.slice(0, 2).join(' · ');
  const extra = item.tags[0] || item.description;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      {showImage ? (
        <Image source={{ uri: item.image }} style={styles.image} contentFit="cover" onError={() => setFailed(true)} />
      ) : (
        <View style={styles.imageFallback}><Icon name="box" color={palette.accentDark} size={22} /></View>
      )}
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { fontSize: type.secondary, lineHeight: type.secondary + 4 }]} numberOfLines={1}>{item.title}</Text>
          {item.price ? (
            <Text style={[styles.price, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>
              {item.price}{item.priceUnit ? ` ${item.priceUnit}` : ''}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.caterer, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{item.caterer}</Text>
        {meta ? <Text style={[styles.meta, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{meta}</Text> : null}
        {dishes ? <Text style={[styles.dishes, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{dishes}</Text> : extra ? (
          <Text style={[styles.extra, { fontSize: type.caption, lineHeight: type.caption + 3 }]} numberOfLines={1}>{extra}</Text>
        ) : null}
      </View>
      <View style={styles.action}>
        <Icon name="chevron" color={palette.accentDark} size={16} />
      </View>
    </Pressable>
  );
}

function mapPackage(
  row: ApiRecord,
  lang: string,
  labels: (choices: { code: string; label: string }[], code: string) => string,
  categories: { code: string; label: string }[],
  capabilities: { code: string; label: string }[],
  diet: { code: string; label: string }[],
): PackageCard {
  const nested = row.provider && typeof row.provider === 'object' ? row.provider as ApiRecord : row.vendor && typeof row.vendor === 'object' ? row.vendor as ApiRecord : null;
  const image = media(textOf(row, 'image', 'photo', 'cover', 'header_image') || textOf(row, 'logo') || textOf(nested, 'logo', 'photo'));
  const cents = centsOf(row, 'price_cents') ?? centsOf(row, 'starting_price_cents');
  const guests = Number(row.number_of_guests ?? row.serves ?? row.guest_count);
  const serves = Number.isFinite(guests) && guests > 0
    ? (lang === 'nl' ? `Voor ${guests} gasten` : lang === 'ar' ? `لـ ${guests} ضيوف` : `Serves ${guests}`)
    : undefined;
  const unit = (textOf(row, 'price_type', 'price_unit', 'unit') || '').toLowerCase();
  const dishes = listOf(row.dishes);
  const tags = [...listOf(row.capabilities).map((code) => labels(capabilities, code)), ...listOf(row.diet).map((code) => labels(diet, code))];
  const categoryCode = textOf(row, 'category', 'category_name');
  return {
    id: String(row.offering_id ?? row.package_id ?? row.id ?? ''),
    providerId: String(row.provider_id ?? row.vendor_id ?? nested?.provider_id ?? nested?.id ?? ''),
    title: present(textOf(row, 'title', 'name', 'package_name', 'offering_name')) || (lang === 'nl' ? 'Pakket' : 'Package'),
    caterer: present(textOf(row, 'business_name', 'provider_name', 'vendor_name') || textOf(nested, 'business_name', 'display_name', 'name')) || (lang === 'nl' ? 'Cateraar' : 'Caterer'),
    city: present(textOf(row, 'city') || textOf(nested, 'city')),
    image,
    price: cents == null ? undefined : packageMoney(cents, row.currency, lang),
    priceUnit: unit === 'per_person' || unit === 'person' ? (lang === 'nl' ? 'p.p.' : 'per person') : undefined,
    serves,
    category: categoryCode ? labels(categories, categoryCode) : undefined,
    dishes,
    tags,
    description: present(textOf(row, 'description', 'details', 'package_description')),
  };
}

function listOf(value: unknown) {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (typeof item === 'string' && item.trim()) return [item.trim()];
      if (item && typeof item === 'object') {
        const text = textOf(item as ApiRecord, 'name', 'title', 'label', 'code');
        return text ? [text] : [];
      }
      return [];
    });
  }
  if (typeof value === 'string' && value.trim()) return value.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
  return [];
}

function media(value?: string) {
  const uri = apiMediaUri(present(value));
  if (!uri || /^https?:\/\/[^/\s]+\/data:/i.test(uri)) return undefined;
  return uri;
}

function present(value?: string | null) {
  if (!value) return undefined;
  const clean = value.trim();
  if (!clean || clean.toLowerCase() === 'null') return undefined;
  return clean;
}

function centsOf(row: ApiRecord, key: string) {
  if (!(key in row) || row[key] == null || row[key] === '') return null;
  const value = Number(row[key]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.sm, gap: spacing.sm },
  header: { padding: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerCopy: { flex: 1, gap: 4 },
  headerTitle: { color: palette.white, fontWeight: '800', letterSpacing: -0.4 },
  headerSub: { color: palette.accentSoft, fontWeight: '600' },
  profileButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  list: { flex: 1 },
  separator: { height: 10 },
  loadError: { gap: 12 },
  resultsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  resultsTitle: { color: palette.ink, fontWeight: '700', flex: 1, paddingRight: 10 },
  count: { color: palette.accentDark, fontWeight: '700', backgroundColor: palette.accentSoft, overflow: 'hidden', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  card: {
    minHeight: 92,
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  cardPressed: { borderColor: palette.accentMid, backgroundColor: palette.surfaceRaised },
  image: { width: 72, height: 72, borderRadius: 12, backgroundColor: palette.well },
  imageFallback: { width: 72, height: 72, borderRadius: 12, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: palette.ink, fontWeight: '800' },
  price: { flexShrink: 0, maxWidth: '42%', color: palette.accentDark, fontWeight: '800', textAlign: 'right' },
  caterer: { color: palette.accentDark, fontWeight: '700' },
  meta: { color: palette.muted, fontWeight: '600' },
  dishes: { color: palette.inkSecondary, fontWeight: '500' },
  extra: { color: palette.muted, fontWeight: '500' },
  action: { width: 22, alignItems: 'center', justifyContent: 'center' },
});
