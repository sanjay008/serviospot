import { market, PlaceSetting } from '@/components/MarketDesign';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { ProfileAvatarButton } from '@/flow2/components/ProfileAvatarButton';
import { control, palette, radius, spacing } from '@/flow2/constants/theme';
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
        <ProfileAvatarButton />
      </View>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Icon name="search" color={palette.muted} size={19} />
          <TextInput
            value={query}
            onChangeText={onQuery}
            placeholder={t(b('Zoek cateraar, keuken of stad', 'Search caterer, cuisine or city'))}
            placeholderTextColor={palette.muted}
            style={[styles.searchInput, { fontSize: type.input, lineHeight: type.input + 4 }]}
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
  discovery: { padding: spacing.md, gap: spacing.sm },
  brandRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  wordmark: { flex: 1, fontWeight: '800', color: palette.white, letterSpacing: -0.3 },
  searchRow: { flexDirection: 'row', gap: spacing.sm, paddingBottom: 2 },
  searchBox: {
    minHeight: control.search,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  searchInput: { flex: 1, minWidth: 0, padding: 0, color: palette.ink, fontWeight: '500' },
  filterButton: {
    width: control.search,
    height: control.search,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
  },
  filterButtonActive: { backgroundColor: palette.accent, borderColor: palette.mint },
});
