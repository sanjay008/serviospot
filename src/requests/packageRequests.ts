import type { ApiRecord } from '../api/types';

export type PackageRequest = ApiRecord & {
  request_type: 'package';
  package_request_id: string;
  view_version: string;
  is_viewed: boolean;
  package_title: string;
  offering_id: number | string;
  provider_name?: string;
  customer_name?: string;
  event_date: string;
  city: string;
  status: string;
  created_at: string;
  updated_at: string;
  conversation_id?: number | string | null;
};

export type ViewRequest = Pick<PackageRequest, 'package_request_id' | 'view_version'>;
export type ViewAck = ViewRequest & { acknowledged_version: string; is_viewed: boolean };

export function isPackageRequest(row: ApiRecord): row is PackageRequest {
  return row.request_type === 'package';
}

// apiRequest has already unwrapped the response envelope.
export function requestRows(data: ApiRecord | ApiRecord[], key: 'requests' | 'leads'): ApiRecord[] {
  const rows = Array.isArray(data) ? data : data?.[key] ?? data?.items ?? data?.results ?? data?.proposals ?? data?.data;
  return Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object' && !Array.isArray(row)) : [];
}

export function packageHistory(rows: ApiRecord[]) {
  return rows.filter(isPackageRequest).sort((a, b) =>
    Number(a.is_viewed) - Number(b.is_viewed) || activity(b) - activity(a));
}

export function displayedRevision(rows: ApiRecord[] | undefined, opened: ViewRequest) {
  return rows?.find(row => isPackageRequest(row) &&
    row.package_request_id === opened.package_request_id && row.view_version === opened.view_version);
}

export function confirmedView(opened: ViewRequest, ack: ViewAck) {
  return ack.is_viewed === true && ack.package_request_id === opened.package_request_id &&
    ack.acknowledged_version === opened.view_version && ack.view_version === opened.view_version;
}

// Ordinary requests retain their existing local read history.
export function requestVersion(row: ApiRecord) {
  if (row.view_version != null) return String(row.view_version);
  return JSON.stringify([row.updated_at ?? row.created_at, row.status, row.last_message_id, row.proposal_count]);
}

export function unseen(row: ApiRecord, version?: string) {
  if (isPackageRequest(row)) return !row.is_viewed;
  if (version === requestVersion(row)) return false;
  const read = row.is_viewed ?? row.is_read;
  if (read != null) return !['1','true'].includes(String(read));
  return !row.viewed_at || Date.parse(String(row.updated_at)) > Date.parse(String(row.viewed_at));
}

export function activity(row: ApiRecord) {
  return Date.parse(String(row.updated_at ?? row.created_at)) || 0;
}
