import { usePackageText } from '@/localization/usePackageText';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Screen } from '@/flow2/components/Screen';
import { API_ENABLED, useGetVendorDashboardQuery, useGetVendorOfferingsQuery, useGetVendorProfileQuery, useSetOfferingActiveMutation } from '@/api';
import { canActivatePackages, isUpgradeRequired, upgradePayloadOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { useApp as useSession } from '@/state/store';
import { Notice } from '@/flow2/components/Notice';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { OfferingSummaryCard } from '@/flow2/components/OfferingSummaryCard';
import { useType } from '@/hooks/use-type';

export default function VendorPackagesTab() {
  const ui = usePackageText();
  const { session, restored } = useSession();
  const type = useType();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const query = useGetVendorOfferingsQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const canActivate = canActivatePackages(query.data, profileQuery.data, dashboardQuery.data);
  const [setOfferingActive, activeState] = useSetOfferingActiveMutation();
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeSource, setUpgradeSource] = useState<unknown>(null);
  const offerings = (query.data?.offerings ?? []).map(row => ({
    ...row,
    id: String(row.offering_id ?? row.id),
    title: row.title || ui('Untitled offering'),
    isActive: activeFromApi(row.is_active),
  }));
  const limit = query.data?.limit;
  const visibleCount = offerings.filter((item) => item.isActive).length;
  const upgradeBody = ui('Upgrade your plan to activate this package.');

  const showUpgrade = (source: unknown) => {
    setUpgradeSource(source ?? profileQuery.data ?? dashboardQuery.data ?? query.data);
    setUpgradeOpen(true);
  };

  const toggleActive = async (id: string, next: boolean) => {
    if (!enabled) return;
    if (next && !canActivate) {
      showUpgrade(profileQuery.data ?? dashboardQuery.data ?? query.data);
      return;
    }
    setError('');
    setPendingId(id);
    try {
      await setOfferingActive({ offering_id: id, is_active: next }).unwrap();
    } catch (cause) {
      if (isUpgradeRequired(cause) || isUpgradeRequired(upgradePayloadOf(cause))) {
        showUpgrade(upgradePayloadOf(cause));
      } else {
        setError(ui('Could not update package visibility. Please try again.'));
      }
    } finally {
      setPendingId('');
    }
  };

  return (
    <Screen
      loading={enabled && query.isLoading}
      refreshing={enabled && query.isFetching && !query.isLoading}
      onRefresh={enabled ? () => { void query.refetch(); } : undefined}
      style={query.isSuccess && offerings.length === 0 ? styles.emptyContent : undefined}
      header={<Header title={ui('Your packages')} subtitle={ui('Manage the packages customers can request')} right={(
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ui('Add package')}
          onPress={() => router.push('/vendor/add-package')}
          style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}>
          <Icon name="plus" color="#FFFFFF" size={21} />
        </Pressable>
      )} />}>
      {query.isError && !query.isFetching && query.data == null ? <Notice tone="error" title={ui('Packages unavailable')} body={ui('Could not load your packages. Pull down to try again.')} /> : null}
      {error ? <Notice tone="error" body={error} /> : null}
      {query.isLoading ? <Text style={styles.loadingText}>{ui('Loading your packages…')}</Text> : null}
      {query.isSuccess && offerings.length > 0 ? (
        <View style={styles.summary}>
          <View style={styles.summaryIcon}><Icon name="box" color={palette.accentDark} size={19} /></View>
          <View style={styles.summaryCopy}>
            <Text style={[styles.summaryTitle, { fontSize: type.body }]}>{ui('Customer visibility')}</Text>
            <Text style={[styles.summaryText, { fontSize: type.small }]}>{visibleCount} {ui('of')} {offerings.length} {ui('packages are currently shown')}</Text>
            {limit != null && <Text style={[styles.summaryText, { fontSize: type.small }]}>{ui('Package limit: {limit}', { limit })}</Text>}
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${offerings.length ? visibleCount * 100 / offerings.length : 0}%` }]} />
            </View>
          </View>
          <View style={styles.countBadge}><Text style={[styles.countText, { fontSize: type.caption }]}>{visibleCount}/{offerings.length}</Text></View>
        </View>
      ) : null}
      {query.isSuccess && offerings.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}><Icon name="box" color={palette.accentDark} size={25} /></View>
          <Text style={[styles.emptyTitle, { fontSize: type.cardTitle }]}>{ui('No packages yet')}</Text>
          <Text style={[styles.emptyText, { fontSize: type.secondary }]}>{ui('Add your first package to show customers what you can serve.')}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/vendor/add-package')} style={styles.emptyAction}>
            <Icon name="plus" color="#FFFFFF" size={18} />
            <Text style={[styles.emptyActionText, { fontSize: type.small }]}>{ui('Add a package')}</Text>
          </Pressable>
        </View>
      ) : null}
      {offerings.map((item) => (
        <View key={item.id} style={styles.packageItem}>
          <OfferingSummaryCard
            item={item}
            footer={(
              <>
              <Pressable accessibilityRole="button" style={styles.editAction}
                onPress={() => router.push({ pathname: '/vendor/add-package', params: { offering_id: item.id } })}>
                <Icon name="edit" size={17} color={palette.accentDark} />
                <Text style={[styles.summaryTitle, { fontSize: type.small }]}>{ui('Edit package')}</Text>
              </Pressable>
              <View style={styles.visibilityRow}>
                <View style={[styles.visibilityIndicator, item.isActive ? styles.visibilityOn : styles.visibilityOff]}>
                  <View style={[styles.visibilityDot, item.isActive ? styles.visibilityDotOn : styles.visibilityDotOff]} />
                </View>
                <View style={styles.visibilityCopy}>
                  <Text style={[styles.visibilityTitle, { fontSize: type.small }]}>{item.isActive ? ui('Visible to customers') : ui('Hidden from customers')}</Text>
                  <Text style={[styles.visibilityHint, { fontSize: type.caption }]}>{item.isActive ? ui('Customers can view and request this package.') : ui('This package is not shown on your profile.')}</Text>
                </View>
                <Switch
                  accessibilityLabel={ui(item.isActive ? 'Hide {title} from customers' : 'Show {title} to customers', { title: item.title })}
                  value={item.isActive}
                  disabled={activeState.isLoading && pendingId === item.id}
                  onValueChange={(value) => { void toggleActive(item.id, value); }}
                  trackColor={{ false: palette.line, true: palette.mint }}
                  thumbColor={item.isActive ? palette.mintDark : '#FFFFFF'}
                />
              </View>
              </>
            )}
          />
        </View>
      ))}
      <UpgradePrompt
        modalOnly
        visible={upgradeOpen}
        title={ui('Packages')}
        body={upgradeBody}
        source={upgradeSource}
        onClose={() => setUpgradeOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  editAction: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, marginBottom: 6 },
  emptyContent: { flexGrow: 1 },
  emptyState: { flex: 1, minHeight: 320, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  emptyIcon: { width: 64, height: 64, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentSoft, marginBottom: 4 },
  emptyTitle: { color: palette.ink, fontWeight: '800' },
  emptyText: { color: palette.muted, textAlign: 'center', lineHeight: 22 },
  emptyAction: { minHeight: 52, borderRadius: radius.full, paddingHorizontal: spacing.lg, marginTop: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: palette.accent },
  emptyActionText: { color: '#FFFFFF', fontWeight: '800' },
  loadingText: { color: palette.muted, paddingVertical: 12 },
  addButton: { width: 40, height: 40, borderRadius: radius.full, borderWidth: 2, borderColor: palette.accentDark, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  addButtonPressed: { opacity: 0.82, transform: [{ scale: 0.96 }] },
  track: { height: 5, backgroundColor: palette.line, borderRadius: 5, marginTop: 6 },
  fill: { height: 5, backgroundColor: palette.accent, borderRadius: 5 },
  summary: { minHeight: 70, borderRadius: radius.lg, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentMid },
  summaryIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  summaryCopy: { flex: 1, gap: 3 },
  summaryTitle: { color: palette.ink, fontWeight: '800' },
  summaryText: { color: palette.muted },
  countBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md, backgroundColor: '#FFFFFF' },
  countText: { color: palette.accentDark, fontWeight: '800' },
  packageItem: { marginBottom: 12 },
  visibilityRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  visibilityIndicator: { width: 10, height: 10, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  visibilityOn: { backgroundColor: palette.mint },
  visibilityOff: { backgroundColor: palette.line },
  visibilityDot: { width: 4, height: 4, borderRadius: 2 },
  visibilityDotOn: { backgroundColor: palette.mintDark },
  visibilityDotOff: { backgroundColor: palette.muted },
  visibilityCopy: { flex: 1, gap: 3 },
  visibilityTitle: { color: palette.ink, fontWeight: '800' },
  visibilityHint: { color: palette.muted, lineHeight: 17 },
});

function activeFromApi(value: unknown): boolean {
  if (value === false || value === 0 || value === '0' || value === 'false' || value === 'inactive') return false;
  return true;
}
