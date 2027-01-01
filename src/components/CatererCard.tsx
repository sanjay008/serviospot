import { market } from '@/components/MarketDesign';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';

export type CatererCardModel = {
  id: string;
  name: string;
  city?: string;
  specialties?: string;
  image?: string;
  imageKind?: 'logo' | 'photo';
  rating?: number;
  reviewCount: number;
  verified: boolean;
  price?: string;
  guests?: string;
  favorite: boolean;
  favoriteBusy?: boolean;
  distanceKm?: number;
  premium?: boolean;
  services?: string;
};

export function CatererCard({
  caterer,
  onPress,
  onFavorite,
}: {
  caterer: CatererCardModel;
  onPress: () => void;
  onFavorite?: () => void;
}) {
  const { t } = useApp();
  const type = useType();
  const [failedUri, setFailedUri] = useState<string>();
  const photo = caterer.imageKind === 'photo';
  const caption = { fontSize: type.caption, lineHeight: type.caption + 4 };
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, caterer.premium && styles.goldCard, pressed && styles.pressed, caterer.premium && pressed && styles.goldPressed]}>
      <View style={styles.top}>
        <View style={styles.art}>
          {caterer.image && failedUri !== caterer.image ? (
            <Image source={{ uri: caterer.image }} contentFit={photo ? 'cover' : 'contain'}
              style={photo ? StyleSheet.absoluteFill : styles.logo} transition={120}
              onError={() => setFailedUri(caterer.image)} accessibilityLabel={caterer.name} />
          ) : (
            <Icon name="photo" size={28} color={palette.mutedSoft} />
          )}
        </View>
        <View style={styles.copy}>
          <View style={styles.heading}>
            <Text style={[styles.name, { fontSize: type.body, lineHeight: type.body + 4 }]} numberOfLines={2}>{caterer.name}</Text>
            {caterer.verified ? <Icon name="verified" color={palette.accent} size={15} /> : null}
          </View>
          {caterer.specialties ? <Text style={[styles.specialties, caption]} numberOfLines={1}>{caterer.specialties}</Text> : null}
          {caterer.services ? <Text style={[styles.specialties, caption]} numberOfLines={1}>{caterer.services}</Text> : null}
          {caterer.city || caterer.distanceKm != null ? (
            <View style={styles.meta}>
              <Icon name="pin" color={palette.muted} size={13} />
              <Text style={[styles.detail, caption]} numberOfLines={1}>
                {[caterer.city, caterer.distanceKm != null ? `${caterer.distanceKm.toFixed(1)} km` : ''].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ) : null}
          <View style={styles.facts}>
            {caterer.rating || caterer.reviewCount ? (
              <View style={styles.meta}>
                <Icon name="star" color={palette.gold} size={13} filled />
                <Text style={[styles.rating, caption]}>
                  {caterer.rating ? caterer.rating.toFixed(1) : null}
                  {caterer.reviewCount ? <Text style={styles.detail}>{caterer.rating ? ' ' : ''}({caterer.reviewCount})</Text> : null}
                </Text>
              </View>
            ) : null}
            {caterer.guests ? (
              <View style={styles.meta}>
                <Icon name="people" color={palette.muted} size={14} />
                <Text style={[styles.detail, caption]}>{caterer.guests}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {onFavorite ? (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: caterer.favorite }}
            accessibilityLabel={caterer.favorite ? t(b('Favoriet verwijderen', 'Remove favorite')) : t(b('Favoriet opslaan', 'Save favorite'))}
            hitSlop={7} disabled={caterer.favoriteBusy} onPress={onFavorite} style={styles.heart}>
            <Icon name="heart" color={caterer.favorite ? palette.danger : palette.muted} size={17} filled={caterer.favorite} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.footer}>
        <View style={styles.priceBadge}>
          <Text style={[styles.price, caption]}>
            {caterer.price ? <><Text style={styles.from}>{t(b('Vanaf', 'Starting from'))} </Text>{caterer.price}</> : t(b('Op aanvraag', 'On request'))}
          </Text>
        </View>
        <View style={styles.link}>
          <Text style={[styles.linkText, caption]}>{t(b('Bekijk cateraar', 'View caterer'))}</Text>
          <Icon name="chevron" color={palette.accentDark} size={14} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { ...market.panel, padding: spacing.md, gap: spacing.sm },
  goldCard: { borderWidth: 2, borderColor: palette.goldMember },
  pressed: { borderColor: palette.accentMid, backgroundColor: palette.surfaceRaised },
  goldPressed: { borderColor: palette.goldMember, backgroundColor: palette.surfaceRaised },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  art: { width: '25%', maxWidth: 104, aspectRatio: 1, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, overflow: 'hidden', backgroundColor: palette.well, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '100%', height: '100%', backgroundColor: palette.surfaceRaised },
  copy: { flex: 1, minWidth: 0, alignSelf: 'center', gap: 3 },
  heading: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  name: { flexShrink: 1, fontWeight: '700', color: palette.ink },
  specialties: { color: palette.accentDark, fontWeight: '500' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  facts: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 10, rowGap: 3 },
  detail: { flexShrink: 1, color: palette.muted, fontWeight: '400' },
  rating: { color: palette.ink, fontWeight: '700' },
  heart: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceRaised, borderRadius: radius.full },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  priceBadge: { backgroundColor: palette.accentSoft, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '100%' },
  price: { color: palette.accentDark, fontWeight: '800' },
  from: { fontWeight: '500' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 'auto' },
  linkText: { color: palette.accentDark, fontWeight: '600', flexShrink: 1 },
});
