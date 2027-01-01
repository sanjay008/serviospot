import { StyleSheet, Text, View } from 'react-native';

import { palette, radius } from '@/flow2/constants/theme';
import { leading, useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { dateLocale, euroLabel, formatDay, trialOpen } from '@/payments/subscription';

export function GoldPlanOffer({
  until,
  label,
  price,
  lang,
  name,
}: {
  until?: string;
  label?: string;
  price?: string;
  lang: string;
  name?: string;
}) {
  const ui = useUiText();
  const type = useType();
  const offerUntil = until || '';
  const open = offerUntil ? trialOpen(offerUntil) : !!label;
  if (!open) return null;
  const dateText = formatDay(offerUntil, dateLocale(lang)) || offerUntil;
  const line = label || (dateText ? `${ui('Free until')} ${dateText}` : '');
  if (!line) return null;

  return (
    <View style={styles.wrap}>
      {name ? <Text style={[styles.name, { fontSize: type.cardTitle }]}>{name}</Text> : null}
      <View style={styles.offer}>
        <Text style={[styles.offerLine, { fontSize: type.caption, lineHeight: leading(type.caption, 3) }]}>{line}</Text>
      </View>
      {price ? <Text style={[styles.price, { fontSize: type.cardTitle }]}>{price}</Text> : null}
      <View style={styles.pay}>
        <Text style={[styles.payLabel, { fontSize: type.caption }]}>{ui('Pay now')}</Text>
        <Text style={[styles.payValue, { fontSize: type.cardTitle }]}>{euroLabel(0, lang)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  name: { color: palette.ink, fontWeight: '800' },
  price: { color: palette.accentDark, fontWeight: '800' },
  offer: {
    alignSelf: 'stretch',
    backgroundColor: '#F6C445',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#E0A825',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offerLine: { color: '#5C3B05', fontWeight: '800', textAlign: 'center' },
  pay: {
    backgroundColor: palette.accentSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.accentMid,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  payLabel: { color: palette.accentDark, fontWeight: '700' },
  payValue: { color: palette.accentDark, fontWeight: '800' },
});
