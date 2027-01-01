import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius, shadow, shadowSoft } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import type { PlanName } from '@/api/types';

export const planTones: Record<PlanName, { tint: string; header: string; button: string; check: string }> = {
  free: { tint: '#EFFAF7', header: '#0E7C72', button: '#0E7C72', check: '#0E7C72' },
  gold: { tint: '#FFFAED', header: '#C4841D', button: '#B45309', check: '#B45309' },
  platinum: { tint: '#EFF5F7', header: '#1F3F4A', button: '#1F3F4A', check: '#1F3F4A' },
};

export function PlanOfferCard({
  code,
  name,
  price,
  summary,
  features,
  trial,
  selected,
  focused = selected,
  compact = false,
  selectLabel,
  selectedLabel,
  onPress,
}: {
  code: PlanName;
  name: string;
  price: string;
  summary?: string;
  features: string[];
  trial?: string;
  selected: boolean;
  focused?: boolean;
  compact?: boolean;
  selectLabel: string;
  selectedLabel: string;
  onPress: () => void;
}) {
  const type = useType();
  const tone = planTones[code];
  const featured = code === 'gold';
  const nameSize = compact ? type.caption : type.label;
  const priceSize = compact ? type.cardTitle : type.prominentTitle;
  const bodySize = compact ? type.small : type.secondary;
  const ctaSize = compact ? type.caption : type.button;

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[name, price, trial].filter(Boolean).join(', ')}
      onPress={onPress}
      style={[
        styles.card,
        compact && styles.compactCard,
        featured && styles.featured,
        focused && styles.focused,
        selected && styles.selected,
        selected && { borderColor: tone.header },
        featured && selected && styles.goldSelected,
      ]}
    >
      <View style={[styles.header, compact && styles.compactHeader, { backgroundColor: tone.header }]}>
        <Text style={[styles.headerName, { fontSize: nameSize }]}>{name}</Text>
        {selected ? (
          <View style={[styles.headerCheck, compact && styles.compactCheck]}>
            <Icon name="check" size={compact ? 11 : 13} color={tone.header} />
          </View>
        ) : (
          <View style={[styles.headerCheck, compact && styles.compactCheck, styles.headerCheckIdle]} />
        )}
      </View>
      <View style={[styles.body, compact && styles.compactBody]}>
        {trial ? (
          <View style={[styles.trial, compact && styles.compactTrial]}>
            <Text style={[styles.trialText, { fontSize: compact ? type.micro : type.caption, lineHeight: leading(compact ? type.micro : type.caption, 3) }]}>{trial}</Text>
          </View>
        ) : compact ? <View style={styles.trialSpacer} /> : null}
        <Text style={[styles.price, { fontSize: priceSize }]}>{price || '—'}</Text>
        {summary ? <Text style={[styles.summary, { fontSize: bodySize, lineHeight: leading(bodySize, 4) }]}>{summary}</Text> : null}
        <View style={styles.features}>
          {features.map((feature, index) => (
            <View key={`${code}-${index}`} style={styles.featureRow}>
              <View style={[styles.featureIcon, compact && styles.compactIcon, { backgroundColor: featured ? palette.goldSoft : palette.accentSoft }]}>
                <Icon name="check" size={compact ? 9 : 11} color={tone.check} />
              </View>
              <Text style={[styles.feature, { fontSize: bodySize, lineHeight: leading(bodySize, 3) }]}>{feature}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.cta, compact && styles.compactCta, { backgroundColor: selected ? tone.button : palette.surface, borderColor: tone.button }]}>
          <Text style={[styles.ctaText, { fontSize: ctaSize, color: selected ? palette.white : tone.button }]}>
            {selected ? selectedLabel : selectLabel}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    ...shadowSoft,
  },
  compactCard: {
    minHeight: 326,
  },
  featured: {
    borderColor: '#E8B84A',
    backgroundColor: '#FFFCF4',
    ...shadow,
  },
  focused: {
    minHeight: 326,
  },
  selected: {
    borderWidth: 2,
  },
  goldSelected: {
    borderColor: '#C4841D',
    borderWidth: 2.5,
  },
  header: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  compactHeader: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  headerName: {
    color: palette.white,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  headerCheck: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    backgroundColor: palette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactCheck: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
  },
  headerCheckIdle: {
    backgroundColor: 'transparent',
  },
  body: {
    padding: 16,
    gap: 12,
  },
  compactBody: {
    flex: 1,
    padding: 12,
    gap: 8,
  },
  trial: {
    alignSelf: 'stretch',
    borderRadius: radius.md,
    backgroundColor: '#F6C445',
    borderWidth: 1,
    borderColor: '#E0A825',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  compactTrial: {
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  trialSpacer: {
    height: 28,
  },
  trialText: {
    color: '#5C3B05',
    fontWeight: '800',
    textAlign: 'center',
  },
  price: {
    color: palette.ink,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  summary: {
    color: palette.muted,
  },
  features: {
    gap: 6,
    flexGrow: 1,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  featureIcon: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  compactIcon: {
    width: 15,
    height: 15,
    borderRadius: radius.sm,
  },
  feature: {
    flex: 1,
    color: palette.inkSecondary,
  },
  cta: {
    minHeight: 44,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  compactCta: {
    minHeight: 36,
    marginTop: 2,
  },
  ctaText: {
    fontWeight: '800',
  },
});
