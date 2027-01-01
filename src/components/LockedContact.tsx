import { StyleSheet, Text, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';
import Svg, { Defs, Filter, FeGaussianBlur, G, Rect } from 'react-native-svg';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { palette, radius } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

const unlock = new Keyframe({
  0: { transform: [{ translateY: 0 }, { translateX: 0 }] },
  35: { transform: [{ translateY: 0 }, { translateX: 0 }] },
  65: { transform: [{ translateY: -5 }, { translateX: 0 }] },
  100: { transform: [{ translateY: -5 }, { translateX: -9 }] },
}).duration(1200);

export function LockedContact({ onUpgrade }: { onUpgrade: () => void }) {
  const { t } = useApp();
  const type = useType();
  const preview = (
    <View style={styles.preview} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={68} viewBox="0 0 300 68" preserveAspectRatio="none">
        <Defs><Filter id="soft"><FeGaussianBlur stdDeviation={3} /></Filter></Defs>
        <G filter="url(#soft)" fill={palette.muted} opacity={0.44}>
          {[14, 31, 48].map((y, i) => (
            <G key={y}>
              <Rect x={8} y={y} width={84 - i * 10} height={7} rx={3} />
              <Rect x={196 + i * 8} y={y} width={96 - i * 8} height={7} rx={3} />
            </G>
          ))}
        </G>
      </Svg>
      <View style={styles.circle}>
        <Animated.View entering={unlock} style={styles.shackle} />
        <View style={styles.lock}><View style={styles.keyhole} /></View>
      </View>
    </View>
  );
  return (
    <Card>
      <Text style={[styles.name, { fontSize: type.caption }]}>ServioSpot customer</Text>
      {preview}
      <Text style={[styles.title, { fontSize: type.cardTitle }]}>{t(b('Ontgrendel klantgegevens', 'Unlock customer contact details'))}</Text>
      <Text style={[styles.note, { fontSize: type.secondary }]}>{t(b('Met Gold of Platinum kun je contactgegevens bekijken.', 'Gold and Platinum include access to customer contact details.'))}</Text>
      <Button label={t(b('Upgrade voor contactgegevens', 'Upgrade plan to view contact details'))} onPress={onUpgrade} />
    </Card>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', justifyContent: 'center', backgroundColor: palette.bg, borderRadius: radius.lg },
  circle: { position: 'absolute', width: 52, height: 52, backgroundColor: palette.accentSoft, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  shackle: { width: 16, height: 13, borderTopLeftRadius: 9, borderTopRightRadius: 9, borderWidth: 3, borderBottomWidth: 0, borderColor: palette.accentDark, marginBottom: -2 },
  lock: { width: 23, height: 16, backgroundColor: palette.accentDark, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  keyhole: { width: 4, height: 7, borderRadius: 2, backgroundColor: palette.white },
  name: { color: palette.accentDark, textAlign: 'center', fontWeight: '600' },
  title: { color: palette.ink, textAlign: 'center', fontWeight: '700' },
  note: { color: palette.inkSecondary, textAlign: 'center' },
});
