import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { customerApi, getAuthToken, vendorApi, useMarkPackageRequestViewedMutation, type ApiRecord } from '@/api';
import type { Session } from '@/data/types';
import { useApp } from '@/state/store';
import { store } from '@/store';
import { confirmedView, displayedRevision, packageHistory, requestVersion, unseen, type PackageRequest } from './packageRequests';

function storageKey(session: Session) {
  const account = session.accountId || session.phone || session.email;
  return session.signedIn && account ? 'request-history-v1:' + session.mode + ':' + account : '';
}

type History = { seen?: Record<string, string> };
export function useRequestHistory(rows: ApiRecord[], focused: boolean) {
  const { session } = useApp();
  const [markViewed] = useMarkPackageRequestViewedMutation();
  const key = storageKey(session);
  const [state, setState] = useState<{ key: string; data: History }>();
  useEffect(() => {
    if (!key || !focused) return;
    let current = true;
    void AsyncStorage.getItem(key).then(value => {
      if (current) setState({ key, data: JSON.parse(value || '{}') });
    }).catch(() => { if (current) setState({ key, data: {} }); });
    return () => { current = false; };
  }, [key, focused]);
  const data = state?.key === key ? state.data : {};
  const unread = (row: ApiRecord, id: string) => unseen(row, data.seen?.[id]);
  const mark = (row: ApiRecord, id: string) => {
    const seen = { [id]: requestVersion(row) };
    setState(previous => {
      const current = previous?.key === key ? previous.data : {};
      return { key, data: { ...current, seen: { ...current.seen, ...seen } } };
    });
    if (key) void AsyncStorage.mergeItem(key, JSON.stringify({ seen })).catch(() => undefined);
  };
  const vendor = session.mode === 'provider';
  const openPackage = async (row: PackageRequest) => {
    const { package_request_id, view_version } = row;
    const opened = { package_request_id, view_version };
    const endpoint = vendor ? vendorApi.endpoints.getLeads : customerApi.endpoints.getRequests;
    const current = () => endpoint.select(undefined)(store.getState()).data;
    // A tap may have been queued before a newer list reached the screen.
    if (!focused || !displayedRevision(current(), opened)) return;
    const token = getAuthToken();
    const result = await markViewed(opened);
    if (token !== getAuthToken() || !result.data || !displayedRevision(current(), opened)) return;
    if (!confirmedView(opened, result.data)) {
      // A stale acknowledgement must leave the badge intact until we load the new revision.
      void store.dispatch(endpoint.initiate(undefined, { forceRefetch: true, subscribe: false }));
      return;
    }
    const acknowledge = (draft: ApiRecord[]) => {
      const matching = displayedRevision(draft, opened);
      if (matching) matching.is_viewed = true;
    };
    if (vendor) store.dispatch(vendorApi.util.updateQueryData('getLeads', undefined, acknowledge));
    else store.dispatch(customerApi.util.updateQueryData('getRequests', undefined, acknowledge));
  };
  const packages = packageHistory(rows).map(row => ({
    id: row.package_request_id, row, unread: !row.is_viewed, mark: () => openPackage(row),
  }));
  return { packages, unread, mark };
}
