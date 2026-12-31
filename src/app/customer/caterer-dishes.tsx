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
import { dishLabel, enabledItems, foodCategories, profileDishGroups } from '@/flow2/data/vendorDishes';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

export default function CatererDishesScreen() {
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const { t, lang } = useApp();
  const lists = useAppOptions();
  const type = useType();
  const query = useGetProviderDetailsQuery(id, { skip: !API_ENABLED || !id, refetchOnMountOrArgChange: true });
  const provider = recordOf(query.data, 'provider', 'vendor', 'provider_details', 'details');
  const source = (provider ?? query.data ?? {}) as Record<string, unknown>;
  const groups = profileDishGroups(source).filter((group) => enabledItems(group).length);
  const types = foodCategories(lists.dishTypes);
  const title = t({ en: 'Dishes', nl: 'Gerechten' });

  if (!API_ENABLED || (!query.isLoading && !provider)) {
    return (
      <Screen header={<Header title={title} back />}>
        <EmptyState icon="store" title={t({ en: 'Not found', nl: 'Niet gevonden' })} body={t({ en: 'These dishes could not be loaded.', nl: 'Deze gerechten konden niet worden geladen.' })} action={t({ en: 'Back', nl: 'Terug' })} onAction={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen loading={query.isLoading} header={<Header title={title} back />}>
      {groups.length ? groups.map((group) => {
        const setup = types.find((item) => item.code === group.type_code);
        return (
          <Card key={group.type_code}>
            <Text style={[styles.heading, { fontSize: type.sectionTitle }]}>{setup ? dishLabel(setup.label, lang) : group.type_code}</Text>
            {enabledItems(group).map((item) => (
              <View key={item.name} style={styles.item}>
                <View style={styles.bullet} />
                <Text style={[styles.name, { fontSize: type.secondary }]}>{item.name}</Text>
              </View>
            ))}
          </Card>
        );
      }) : (
        <EmptyState title={title} body={t({ en: 'This caterer has not published dishes yet.', nl: 'Deze cateraar heeft nog geen gerechten gepubliceerd.' })} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { color: palette.ink, fontWeight: '800', marginBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  bullet: { width: 7, height: 7, borderRadius: 4, marginTop: 6, backgroundColor: palette.accent },
  name: { flex: 1, color: palette.ink, fontWeight: '600' },
});
