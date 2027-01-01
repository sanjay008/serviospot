import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RequestListCard } from '@/components/RequestListCard';
import { readableStatus, requestDate } from '@/components/RequestBrief';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Notice } from '@/flow2/components/Notice';
import { palette, radius } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import type { useRequestHistory } from '@/requests/history';

type Packages = ReturnType<typeof useRequestHistory>['packages'];

export function RequestGroups({ packages, selected, vendor, failed, children }: {
  packages: Packages; selected: boolean; vendor?: boolean; failed: boolean; children: ReactNode;
}) {
  const { t } = useApp();
  const type = useType();
  const count = packages.filter(item => item.unread).length;
  return (
    <>
      <View style={styles.tabs} accessibilityRole="tablist">
        {[t(b('Aanvragen', 'Requests')), t(b('Pakketaanvragen', 'Package requests'))].map((label, index) => {
          const active = selected === (index === 1);
          return (
            <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: active }}
              onPress={() => router.setParams({ view: index ? 'packages' : 'requests' })}
              style={[styles.tab, active && styles.active]}>
              <Text style={[styles.label, { fontSize: type.secondary }, active && styles.green]}>{label}</Text>
              {index === 1 && count > 0 && <Text style={styles.count}>{count > 99 ? '99+' : count}</Text>}
            </Pressable>
          );
        })}
      </View>
      {!selected ? children : (
        <>
          {failed && <Notice tone="error" body={t(b('Bijwerken mislukt. Trek omlaag om opnieuw te proberen.', 'Could not refresh requests. Pull down to retry.'))} />}
          {!failed && !packages.length && <EmptyState icon="box" title={t(b('Nog geen pakketaanvragen', 'No package requests yet'))}
            body={vendor ? t(b('Aanvragen voor je pakketten verschijnen hier.', 'Customer requests for your packages appear here.'))
              : t(b('Kies een pakket en verstuur een aanvraag.', 'Use “Collect this deal” on a package to send a request.'))} />}
          {packages.map(item => <PackageCard key={item.id + '@' + item.row.view_version} item={item} vendor={vendor} />)}
        </>
      )}
    </>
  );
}

function PackageCard({ item, vendor }: { item: Packages[number]; vendor?: boolean }) {
  const { t, lang } = useApp();
  const { row, unread } = item;
  const title = row.package_title || t(b('Pakket', 'Package'));
  const name = vendor ? row.customer_name : row.provider_name;
  const offering = row.offering_id;
  const date = row.event_date ? requestDate(String(row.event_date), lang) : '';
  const status = row.status === 'sent' || !row.status
    ? vendor ? t(b('Ontvangen', 'Received')) : t(b('Verzonden', 'Sent'))
    : t(readableStatus(String(row.status)));
  const canOpenPackage = !vendor && !!offering;
  const canChat = !!row.conversation_id;
  const mark = () => { void item.mark(); };
  const openCard = () => {
    mark();
    if (canChat) {
      router.navigate({ pathname: vendor ? '/vendor/(tabs)/chat' : '/customer/(tabs)/chat', params: { conversation: String(row.conversation_id) } });
      return;
    }
    if (canOpenPackage) router.push({ pathname: '/customer/package/[id]', params: { id: String(offering) } });
  };
  return (
    <RequestListCard
      title={title}
      subtitle={name ? String(name) : undefined}
      meta={[date, row.city].filter(Boolean).join(' · ')}
      status={status}
      unread={unread}
      unreadLabel={t(b('Ongelezen', 'Unread'))}
      onPress={openCard}
    />
  );
}

export const requestStyles = StyleSheet.create({
  unread: { backgroundColor: palette.accentSoft, borderColor: palette.accentMid },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
});
const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: palette.line },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48, gap: 5, borderBottomWidth: 3, borderColor: 'transparent' },
  active: { borderColor: palette.accent },
  label: { flexShrink: 1, textAlign: 'center', color: palette.muted, fontWeight: '700' },
  green: { color: palette.accentDark },
  count: { color: palette.surface, backgroundColor: palette.accent, borderRadius: radius.md, paddingHorizontal: 6, paddingVertical: 2, fontSize: 12, fontWeight: '800', overflow: 'hidden' },
});
