import { market, PlaceSetting } from '@/components/MarketDesign';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

export function CustomerDiscoveryBar({
  query,
  onQuery,
  filtersActive,
  onFilter,
}: {
  query: string;
  onQuery: (value: string) => void;
  filtersActive: boolean;
  onFilter: () => void;
}) {
  const { t } = useApp();
  const type = useType();
  return (
    <View style={[market.hero, styles.discovery]}>
      <View style={styles.brandRow}>
        <PlaceSetting />
        <Text style={[styles.wordmark, { fontSize: type.sectionTitle }]}>ServioSpot</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(b('Profiel', 'Profile'))}
          onPress={() => router.push('/customer/account' as never)}
          style={styles.profileButton}>
          <Icon name="person" color={palette.ink} size={18} />
        </Pressable>
      </View>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Icon name="search" color={palette.muted} size={19} />
          <TextInput
            value={query}
            onChangeText={onQuery}
            placeholder={t(b('Zoek cateraar, keuken of stad', 'Search caterer, cuisine or city'))}
            placeholderTextColor={palette.muted}
            style={[styles.searchInput, { fontSize: type.label, lineHeight: type.label + 5 }]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query ? <Pressable accessibilityRole="button" accessibilityLabel={t(b('Wissen', 'Clear'))} onPress={() => onQuery('')}><Icon name="close" color={palette.muted} size={18} /></Pressable> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t(b('Filters', 'Filters'))} onPress={onFilter} style={[styles.filterButton, filtersActive && styles.filterButtonActive]}>
          <Icon name="filter" color={filtersActive ? '#FFFFFF' : palette.accentDark} size={19} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  discovery: { padding: 12, gap: 8, borderRadius: 20 },
  brandRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  wordmark: { flex: 1, fontWeight: '800', color: palette.white, letterSpacing: -0.7 },
  profileButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  searchRow: { flexDirection: 'row', gap: 10, paddingBottom: 2 },
  searchBox: {
    minHeight: 48,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  searchInput: { flex: 1, minWidth: 0, padding: 0, color: palette.ink, fontWeight: '500' },
  filterButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  filterButtonActive: { backgroundColor: palette.accent, borderColor: palette.mint },
});
