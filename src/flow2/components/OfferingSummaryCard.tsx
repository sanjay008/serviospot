import { packagePriceOptions, packageDraft, packageImageUrl, packageMoney } from '@/flow2/data/packages';
import { usePackageOptions } from '@/flow2/data/usePackageOptions';
import { usePackageText } from '@/localization/usePackageText';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useState, type ReactNode } from 'react';

import type { VendorOffering } from '@/api/vendorApi';
import { currentLanguage } from '@/localization/i18n';
import { Card } from '@/flow2/components/Card';
import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

export function OfferingSummaryCard({ item, footer, showImage = true }: { item: VendorOffering; footer?: ReactNode; showImage?: boolean }) {
  const ui = usePackageText();
  const type = useType();
  const { categoryFor, capabilities, diet, labels } = usePackageOptions();
  const draft = packageDraft(item);
  const priceLabel = packagePriceOptions.find(option => option.value === draft.price_type)?.label;
  const serving = draft.number_of_guests ? ui('Serves {count}', { count: draft.number_of_guests }) : '';
  const group = categoryFor(draft.category);
  const category = group?.label ?? draft.category;
  const dishes = draft.dishes;
  const otherDescription = draft.description;
  const tags = [...draft.capabilities.map(code => labels(capabilities, code)), ...draft.diet.map(code => labels(diet, code))];
  const image = packageImageUrl(item);
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <Card style={styles.card}>
      {showImage ? (
        image && !imageFailed ? (
          <Image source={{ uri: image }} style={styles.image} contentFit="cover" accessibilityLabel={ui('Package image')} onError={() => setImageFailed(true)} />
        ) : (
          <View style={styles.imageFallback}><Icon name="box" color={palette.accentDark} size={28} /></View>
        )
      ) : null}
      <View style={styles.heading}>
        <Text style={[styles.title, { fontSize: type.cardTitle, lineHeight: type.cardTitle + 4 }]} numberOfLines={2}>{item.title || ui('Untitled offering')}</Text>
        <View style={styles.priceGroup}>
          <Text style={[styles.price, { fontSize: type.body, lineHeight: type.body + 4 }]}>{item.price_cents == null ? ui('On request') : packageMoney(Number(item.price_cents), item.currency, currentLanguage())}</Text>
          {item.price_cents != null && priceLabel ? <Text style={[styles.priceUnit, { fontSize: type.small }]}>{ui(priceLabel)}</Text> : null}
        </View>
      </View>
      {(item.category || serving) ? (
        <Text style={[styles.meta, { fontSize: type.small }]} numberOfLines={2}>{[category, serving].filter(Boolean).join(' · ')}</Text>
      ) : null}
      {dishes.length > 0 && (
        <View style={styles.dishList}>
          <Text style={[styles.title, { fontSize: type.secondary }]}>{group?.title ?? ui('Included')}</Text>
          {dishes.map((dish, index) => (
            <View key={`${index}-${dish}`} style={styles.dishRow}>
              <Text style={[styles.bullet, { lineHeight: type.secondary + 5 }]}>•</Text>
              <Text style={[styles.dishName, { fontSize: type.secondary, lineHeight: type.secondary + 5 }]}>{dish}</Text>
            </View>
          ))}
        </View>
      )}
      {otherDescription ? <Text style={[styles.details, { fontSize: type.caption, lineHeight: type.caption + 4 }]} numberOfLines={3}>{otherDescription}</Text> : null}
      {tags.length > 0 && (
        <View style={styles.tags}>
          {tags.map((label, i) => <Text key={i} style={[styles.tag, { fontSize: type.small }]}>{label}</Text>)}
        </View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  image: { width: '100%', height: 160, borderRadius: radius.lg, backgroundColor: palette.well },
  imageFallback: { width: '100%', height: 160, borderRadius: radius.lg, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { color: palette.accentDark, backgroundColor: palette.well, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 5 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, color: palette.ink, fontWeight: '800' },
  priceGroup: { maxWidth: '48%', alignItems: 'flex-end', gap: 4 },
  priceUnit: { color: palette.inkSecondary, fontWeight: '600', textAlign: 'right' },
  price: { paddingVertical: 5, paddingHorizontal: 10, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: palette.accentSoft, color: palette.accentDark, fontWeight: '800', textAlign: 'right' },
  meta: { color: palette.muted, fontWeight: '600' },
  dishList: { gap: 4 },
  dishRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bullet: { color: palette.accent, fontSize: 16, fontWeight: '700' },
  dishName: { flex: 1, color: palette.ink },
  details: { color: palette.ink },
  footer: { marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: palette.line },
});
