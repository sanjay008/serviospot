import { useUiText } from '@/localization/useUiText';
import { StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';

import type { VendorOffering } from '@/api/vendorApi';
import { euro } from '@/data/format';
import { Card } from '@/flow2/components/Card';
import { palette } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

export function OfferingSummaryCard({ item, footer }: { item: VendorOffering; footer?: ReactNode }) {
  const ui = useUiText();
  const type = useType();
  const description = item.description?.trim() ?? '';
  const includesIndex = description.toLocaleLowerCase().indexOf('includes:');
  const rawServing = includesIndex >= 0 ? description.slice(0, includesIndex).trim().replace(/\.$/, '') : '';
  const serving = rawServing.replace(/^Serves (\d+) people$/i, (_, count: string) => ui('Serves {count}', { count }));
  const descriptionDishes = includesIndex >= 0 ? description.slice(includesIndex + 'includes:'.length).trim() : '';
  const dishes = Array.isArray(item.dishes) ? item.dishes.join(', ') : item.dishes || descriptionDishes;
  const otherDescription = includesIndex < 0 && !item.dishes ? description : '';

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <Text style={[styles.title, { fontSize: type.cardTitle, lineHeight: type.cardTitle + 4 }]} numberOfLines={2}>{item.title || ui('Untitled offering')}</Text>
        <Text style={[styles.price, { fontSize: type.body, lineHeight: type.body + 4 }]}>{euro(item.price_cents == null ? null : Number(item.price_cents))}</Text>
      </View>
      {(item.category || serving) ? (
        <Text style={[styles.meta, { fontSize: type.small }]} numberOfLines={2}>{[item.category, serving].filter(Boolean).join(' · ')}</Text>
      ) : null}
      {dishes ? <Text style={[styles.details, { fontSize: type.caption, lineHeight: type.caption + 4 }]} numberOfLines={3}>{dishes}</Text> : null}
      {otherDescription ? <Text style={[styles.details, { fontSize: type.caption, lineHeight: type.caption + 4 }]} numberOfLines={3}>{otherDescription}</Text> : null}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, color: palette.ink, fontWeight: '800' },
  price: { maxWidth: '48%', paddingVertical: 5, paddingHorizontal: 10, overflow: 'hidden', borderRadius: 14, backgroundColor: palette.accentSoft, color: palette.accentDark, fontWeight: '800', textAlign: 'right' },
  meta: { color: palette.muted, fontWeight: '600' },
  details: { color: palette.ink },
  footer: { marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: palette.line },
});
