import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, useGetProviderDetailsQuery } from '@/api';
import { recordOf } from '@/api/mappers';
import { Card } from '@/flow2/components/Card';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { optionText } from '@/flow2/data/options';
import { cuisineOfferSummary, providerOfferOf } from '@/flow2/data/providerOffer';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

const KINDS = ['cuisine', 'drinks', 'services', 'rentals'] as const;
type Kind = (typeof KINDS)[number];

export default function CatererOfferScreen() {
  const { id = '', kind = 'cuisine' } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const { t, lang } = useApp();
  const lists = useAppOptions();
  const type = useType();
  const offerKind: Kind = KINDS.includes(kind as Kind) ? kind as Kind : 'cuisine';
  const query = useGetProviderDetailsQuery(id, { skip: !API_ENABLED || !id, refetchOnMountOrArgChange: true });
  const provider = recordOf(query.data, 'provider', 'vendor', 'provider_details', 'details');
  const offer = provider ? providerOfferOf(provider, lists.cuisineRegions) : null;
  const title = offerKind === 'cuisine' ? t({ en: 'Cuisine', nl: 'Keuken' })
    : offerKind === 'drinks' ? t({ en: 'Drinks', nl: 'Drank' })
      : offerKind === 'services' ? t({ en: 'Services', nl: 'Diensten' })
        : t({ en: 'Rentals', nl: 'Verhuur' });
  const rows = offerRows(offerKind, offer, lists, lang);

  if (!API_ENABLED || (!query.isLoading && !provider)) {
    return (
      <Screen header={<Header title={title} back />}>
        <EmptyState icon="store" title={t({ en: 'Not found', nl: 'Niet gevonden' })} body={t({ en: 'This caterer offer could not be loaded.', nl: 'Dit aanbod kon niet worden geladen.' })} action={t({ en: 'Back', nl: 'Terug' })} onAction={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen loading={query.isLoading} header={<Header title={title} back />}>
      {rows.length ? (
        <Card>
          {rows.map((row, index) => (
            <View key={`${row.label}-${index}`} style={[styles.row, index > 0 && styles.divider]}>
              <Text style={[styles.label, { fontSize: type.secondary }]}>{row.label}</Text>
              {row.value ? <Text style={[styles.value, { fontSize: type.secondary }]}>{row.value}</Text> : null}
            </View>
          ))}
        </Card>
      ) : (
        <EmptyState title={title} body={t({ en: 'This caterer has not published these options yet.', nl: 'Deze cateraar heeft deze opties nog niet gepubliceerd.' })} />
      )}
    </Screen>
  );
}

function offerRows(
  kind: Kind,
  offer: ReturnType<typeof providerOfferOf> | null,
  lists: ReturnType<typeof useAppOptions>,
  lang: 'nl' | 'en' | 'ar',
) {
  if (!offer) return [];
  if (kind === 'cuisine') {
    const summary = cuisineOfferSummary(offer, lists.cuisineRegions, (label) => optionText(label, lang));
    return summary ? [{ label: summary, value: '' }] : [];
  }
  const codes = kind === 'drinks' ? offer.drinkOfferings : kind === 'services' ? offer.serviceOfferings : offer.rentalItems;
  const options = kind === 'drinks' ? lists.drinkOfferings : kind === 'services' ? lists.serviceOfferings : lists.rentalItems;
  return codes.map((code) => {
    const match = options.find((item) => item.value === code);
    return { label: match ? optionText(match.label, lang) : code.replaceAll('_', ' '), value: '' };
  });
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, gap: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  label: { color: palette.ink, fontWeight: '700' },
  value: { color: palette.muted },
});
