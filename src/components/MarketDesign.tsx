import { StyleSheet, View } from 'react-native';
import { palette, radius, shadowSoft, control } from '@/constants/theme';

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
  hero: { backgroundColor: palette.ink, borderRadius: radius.xxl, overflow: 'hidden', padding: 20, gap: 8 },
  panel: { elevation: 0, shadowOpacity: 0, backgroundColor: palette.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: palette.line },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileDetails: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#395854' },
  section: { gap: 8 },
  sectionTitle: { color: palette.inkSecondary, fontWeight: '700', paddingHorizontal: 4 },
  field: { minHeight: control.height, borderRadius: radius.md, borderWidth: 1, borderColor: palette.lineStrong, backgroundColor: palette.surfaceRaised },
  sheet: { width: '100%', maxWidth: 600, alignSelf: 'center', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: palette.surface },
  dialog: { alignSelf: 'center', borderRadius: 28, borderTopWidth: 5, borderTopColor: palette.accentMid, ...shadowSoft },
  backAction: { flex: 0.65, paddingHorizontal: 10 },
  grip: { width: 38, height: 4, borderRadius: 4, backgroundColor: palette.lineStrong, alignSelf: 'center', marginVertical: 8 },
  dock: { backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  tab: { width: 44, height: 30, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabSelected: { backgroundColor: palette.accentSoft },
});

const styles = StyleSheet.create({
  mark: { flexShrink: 0, width: 36, height: 36, backgroundColor: palette.ink, padding: 3, borderRadius: 18 },
  rim: { flex: 1, borderRadius: 100, borderWidth: 2, borderColor: palette.mint, alignItems: 'center', justifyContent: 'center' },
  plate: { width: '76%', height: '76%', borderRadius: 100, borderColor: palette.mint, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  leaf: { width: '46%', height: '28%', borderTopStartRadius: 60, borderBottomEndRadius: 60, backgroundColor: palette.mint },
  citrus: { width: '50%', height: '26%', borderBottomLeftRadius: 60, borderBottomRightRadius: 60, backgroundColor: palette.saffron },
});
