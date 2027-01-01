import { market } from '@/components/MarketDesign';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { money } from '@/flow2/data/format';
import { b } from '@/flow2/data/options';
import type { Proposal, ProposalStatus } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';

const STATUS_TONE: Record<ProposalStatus, { nl: string; en: string }> = {
  new: b('Nieuw', 'New'),
  interested: b('Interesse', 'Interested'),
  contact: b('Contact aangevraagd', 'Contact requested'),
  rejected: b('Afgewezen', 'Rejected'),
  sent: b('Verzonden', 'Sent'),
};

export function ProposalCard({ proposal, onPress }: { proposal: Proposal; onPress: () => void }) {
  const { t, lang } = useApp();
  const type = useType();
  const deviations = proposal.lines.filter((line) => line.differs).length;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, market.panel]}>
      <View style={styles.head}>
        <Text style={[styles.name, { fontSize: type.cardTitle }]}>{proposal.providerName}</Text>
        <View style={styles.status}>
          <Text style={[styles.statusText, { fontSize: type.small }]}>{t(STATUS_TONE[proposal.status])}</Text>
        </View>
      </View>
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Icon name="compare" color={palette.accent} size={15} />
          <Text style={[styles.metricText, { fontSize: type.caption }]}>
            {t(b('Match', 'Match'))} {proposal.matchScore}%
          </Text>
        </View>
        <Text style={[styles.price, { fontSize: type.screenTitle }]}>{money(proposal.total, lang)}</Text>
      </View>
      <Text style={[styles.desc, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{t(proposal.description)}</Text>
      <View style={styles.footer}>
        <Text style={[styles.footerText, { fontSize: type.caption }]}>
          {money(proposal.perGuest, lang)} {t(b('p.p.', 'p.p.'))}
        </Text>
        {deviations > 0 ? (
          <Text style={[styles.deviations, { fontSize: type.caption }]}>
            {deviations} {t(b('afwijking(en)', 'deviation(s)'))}
          </Text>
        ) : (
          <Text style={[styles.match, { fontSize: type.caption }]}>{t(b('Voldoet aan aanvraag', 'Meets the request'))}</Text>
        )}
        <Icon name="chevron" color={palette.muted} size={16} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
    gap: 10,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontWeight: '800', color: palette.ink },
  status: {
    backgroundColor: palette.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: palette.accentMid,
  },
  statusText: { fontWeight: '700', color: palette.accentDark },
  metrics: { padding: 12, borderRadius: radius.lg, backgroundColor: palette.accentSoft, flexWrap: 'wrap', gap: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricText: { color: palette.muted, fontWeight: '500' },
  price: { fontWeight: '800', color: palette.ink },
  desc: { color: palette.inkSecondary },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  footerText: { color: palette.muted },
  deviations: { flex: 1, fontWeight: '600', color: palette.warning },
  match: { flex: 1, fontWeight: '600', color: palette.mintDark },
});
