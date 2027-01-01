import { StyleSheet, View } from 'react-native';
import { control, layout, palette, radius, shadowSoft, spacing } from '@/constants/theme';

// Concentric rims and a citrus garnish echo a place setting.
export function PlaceSetting() {
  return (
    <View accessible={false} pointerEvents="none" style={styles.mark}>
      <View style={styles.rim}>
        <View style={styles.plate}>
          <View style={styles.leaf} />
          <View style={styles.citrus} />
        </View>
      </View>
    </View>
  );
}

export const market = StyleSheet.create({
  hero: { backgroundColor: palette.ink, borderRadius: radius.xl, overflow: 'hidden', padding: spacing.xl, gap: spacing.sm },
  panel: { elevation: 0, shadowOpacity: 0, backgroundColor: palette.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  profileDetails: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: '#395854' },
  section: { gap: spacing.sm },
  sectionTitle: { color: palette.inkSecondary, fontWeight: '700', paddingHorizontal: spacing.xxs },
  field: { minHeight: control.height, borderRadius: radius.md, borderWidth: 1, borderColor: palette.lineStrong, backgroundColor: palette.surfaceRaised },
  sheet: { width: '100%', maxWidth: 600, alignSelf: 'center', borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, backgroundColor: palette.surface },
  dialog: { alignSelf: 'center', borderRadius: radius.xxl, borderTopWidth: 5, borderTopColor: palette.accentMid, ...shadowSoft },
  backAction: { flex: 0.65, paddingHorizontal: 10 },
  grip: { width: 38, height: 4, borderRadius: radius.full, backgroundColor: palette.lineStrong, alignSelf: 'center', marginVertical: spacing.sm },
  dock: { backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: spacing.md, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  tab: { width: layout.touch, height: 30, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  tabSelected: { backgroundColor: palette.accentSoft },
});

const styles = StyleSheet.create({
  mark: { flexShrink: 0, width: 36, height: 36, backgroundColor: palette.ink, padding: 3, borderRadius: 18 },
  rim: { flex: 1, borderRadius: 100, borderWidth: 2, borderColor: palette.mint, alignItems: 'center', justifyContent: 'center' },
  plate: { width: '76%', height: '76%', borderRadius: 100, borderColor: palette.mint, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  leaf: { width: '46%', height: '28%', borderTopStartRadius: 60, borderBottomEndRadius: 60, backgroundColor: palette.mint },
  citrus: { width: '50%', height: '26%', borderBottomLeftRadius: 60, borderBottomRightRadius: 60, backgroundColor: palette.saffron },
});
