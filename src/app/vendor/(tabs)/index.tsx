import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { API_ENABLED, type ApiRecord, type VendorOffering, useGetLeadsQuery, useGetVendorDashboardQuery, useGetVendorOfferingsQuery, useGetVendorProfileQuery } from '@/api';
import { isUpgradeRequired, planFeaturesOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { rowsOf } from '@/api/mappers';
import { Notice } from '@/components/Notice';
import { useApp as useSession } from '@/state/store';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Screen } from '@/flow2/components/Screen';
import { OfferingSummaryCard } from '@/flow2/components/OfferingSummaryCard';
import { EmptyState } from '@/flow2/components/EmptyState';
import { palette } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useResponsive } from '@/hooks/use-responsive';
import { useType } from '@/hooks/use-type';

type DashboardType = {
  metricValue: number;
  metricLabel: number;
  sectionTitle: number;
  sectionSub: number;
  icon: number;
};

function useDashboardType(): DashboardType {
  const scale = useType();
  const { width } = useResponsive();
  return {
    metricValue: scale.display,
    metricLabel: scale.secondary,
    sectionTitle: scale.sectionTitle,
    sectionSub: scale.small,
    icon: width < 360 ? 15 : width >= 768 ? 20 : 17,
  };
}

export default function VendorDashboardScreen() {
  const ui = useUiText();
  const { t, onboarding } = useApp();
  const { session, restored } = useSession();
  const skipHomeQueries = !API_ENABLED || !restored || !session.signedIn || session.mode !== 'provider' || !session.hasProviderProfile;
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: skipHomeQueries });
  const sentQuery = useGetLeadsQuery('sent', { skip: skipHomeQueries });
  const offeringsQuery = useGetVendorOfferingsQuery(undefined, { skip: skipHomeQueries });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: skipHomeQueries });
  const features = planFeaturesOf(dashboardQuery.data, profileQuery.data, offeringsQuery.data);
  const packagesLocked = (features.present && !features.packagesEnabled) || isUpgradeRequired(offeringsQuery.data);
  const leadsLocked = (features.present && !features.leadsEnabled) || isUpgradeRequired(dashboardQuery.data);
  const type = useDashboardType();
  const dashboard = dashboardRecord(dashboardQuery.data);
  const dashboardNewLeads = dashboardCount(dashboard, ['to_answer', 'new_leads', 'newLeads', 'new_requests', 'newRequests', 'new_leads_count']);
  const dashboardSentProposals = dashboardCount(dashboard, ['prices_sent', 'sent_proposals', 'sentProposals', 'proposals_sent', 'proposalsSent', 'sent_proposals_count']);
  const newLeads = dashboardNewLeads == null ? '—' : String(dashboardNewLeads);
  const sentProposals = sentQuery.data != null
    ? String(rowsOf(sentQuery.data).length)
    : sentQuery.isLoading ? '…' : String(dashboardSentProposals ?? '—');
  const offerings = rowsOf(offeringsQuery.data) as VendorOffering[];

  return (
    <Screen
      loading={!skipHomeQueries && (dashboardQuery.isLoading || offeringsQuery.isLoading)}
      refreshing={!skipHomeQueries && (dashboardQuery.isFetching || offeringsQuery.isFetching || sentQuery.isFetching) && !(dashboardQuery.isLoading || offeringsQuery.isLoading)}
      onRefresh={!skipHomeQueries ? () => { void Promise.all([dashboardQuery.refetch(), offeringsQuery.refetch(), sentQuery.refetch()]); } : undefined}
      header={(
        <Header
          title={onboarding.profileName || t(b('Vendor dashboard', 'Vendor dashboard'))}
          subtitle={t(b('Overzicht van aanvragen en je pakketten', 'A clear overview of requests and your packages'))}
        />
      )}>
      {dashboardQuery.isError ? <Notice tone="error" title={ui('Dashboard unavailable')} body={ui('Could not load your dashboard. Pull down to try again.')} /> : null}
      {leadsLocked ? <UpgradePrompt title={ui('Requests')} body={ui('Upgrade your plan to receive customer requests.')} source={dashboardQuery.data ?? profileQuery.data} /> : null}
      {packagesLocked ? <UpgradePrompt title={ui('Packages')} body={ui('Upgrade your plan to manage packages.')} source={offeringsQuery.data} /> : null}
      {!packagesLocked && offeringsQuery.isError ? <Notice tone="error" title={ui('Packages unavailable')} body={ui('Could not load your packages. Pull down to try again.')} /> : null}
      <View style={styles.metrics}>
        <MetricCard label={t(b('Nieuwe aanvragen', 'New requests'))} value={newLeads} icon="inbox" type={type} onPress={() => router.push({ pathname: '/vendor/leads', params: { view: 'requests' } } as any)} />
        <MetricCard label={t(b('Verstuurde voorstellen', 'Proposals sent'))} value={sentProposals} icon="send" type={type} onPress={() => router.push({ pathname: '/vendor/leads', params: { view: 'proposals' } } as any)} />
      </View>

      <View style={styles.sectionHeading}>
        <View style={styles.sectionTitleRow}>
          <Text style={[styles.sectionTitle, { fontSize: type.sectionTitle, lineHeight: type.sectionTitle + 6 }]}>{t(b('Jouw pakketten', 'Your packages'))}</Text>
          {!packagesLocked && offerings.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ui('Add package')}
              onPress={() => router.push('/vendor/add-package')}
              style={({ pressed }) => [styles.addPackageButton, pressed && styles.addPackageButtonPressed]}>
              <Icon name="plus" color="#FFFFFF" size={21} />
            </Pressable>
          ) : null}
        </View>
        <Text style={[styles.sectionSub, { fontSize: type.sectionSub, lineHeight: type.sectionSub + 5 }]}>{t(b('Gerechten die je kunt aanbieden, en voor hoeveel mensen.', 'Dishes you can offer, and for how many people.'))}</Text>
      </View>

      {!packagesLocked && offeringsQuery.isLoading ? <Text style={styles.emptyText}>{ui('Loading offerings…')}</Text> : null}
      {!packagesLocked && offeringsQuery.isSuccess
        ? offerings?.length
          ? offerings.map((item) => <OfferingSummaryCard key={item.id} item={item} />)
          : <EmptyState icon="food" title={ui('No packages yet')} body={t(b('Voeg je cateringpakketten toe zodat klanten zien wat je aanbiedt.', 'Add your catering packages so customers can see what you offer.'))} actionVariant="primary" action={ui('Add package')} onAction={() => router.push('/vendor/add-package')} />
        : null}
    </Screen>
  );
}

function dashboardRecord(data: ApiRecord | undefined): ApiRecord | undefined {
  if (!data) return undefined;
  for (const key of ['dashboard', 'counts', 'summary']) {
    const value = data[key];
    if (isApiRecord(value)) return value;
  }
  return data;
}

function isApiRecord(value: unknown): value is ApiRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function dashboardCount(data: ApiRecord | undefined, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = data?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return undefined;
}

function MetricCard({ label, value, icon, type, onPress }: { label: string; value: string; icon: 'inbox' | 'send'; type: DashboardType; onPress: () => void }) {
  const ui = useUiText();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [market.hero, styles.metric, pressed && { opacity: 0.72 }]}>
      <View style={styles.metricTop}>
        <View style={styles.metricIcon}><Icon name={icon} color={palette.accentDark} size={type.icon} /></View>
        <Text style={[styles.metricValue, { fontSize: type.metricValue, lineHeight: type.metricValue + 4 }]}>{value}</Text>
      </View>
      <Text style={[styles.metricLabel, { fontSize: type.metricLabel, lineHeight: type.metricLabel + 5 }]}>{label}</Text>
      <View style={styles.metricAction}>
        <Text style={{ flexShrink: 1, color: palette.saffron, fontSize: type.metricLabel, fontWeight: '700' }}>{ui('View')}</Text>
        <Icon name="chevron" color={palette.saffron} size={15} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metric: { flexGrow: 1, flexShrink: 1, flexBasis: 138, minWidth: 0, padding: 15, gap: 12, borderRadius: 22 },
  metricTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' },
  metricIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  metricValue: { fontVariant: ['tabular-nums'], flexShrink: 1, color: palette.white, fontWeight: '800' },
  metricLabel: { flexGrow: 1, color: palette.white, fontWeight: '600' },
  metricAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: '#486561' },
  sectionHeading: { gap: 5, paddingTop: 4 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { flex: 1, marginEnd: 12, color: palette.ink, fontWeight: '700' },
  sectionSub: { color: palette.muted },
  addPackageButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: palette.accentDark, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  addPackageButtonPressed: { opacity: 0.82, transform: [{ scale: 0.96 }] },
  emptyText: { color: palette.muted, width: '100%', textAlign: 'center', paddingVertical: 24, alignSelf: 'center' },
});
