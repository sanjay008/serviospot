import test from 'node:test';
import assert from 'node:assert/strict';
import {
  confirmedView, displayedRevision, isPackageRequest, packageHistory, requestRows, requestVersion, unseen,
} from '../src/requests/packageRequests.ts';

const row = {
  request_type: 'package', package_request_id: 'pr_284', offering_id: 42, provider_id: 17,
  package_title: 'Summer buffet', provider_name: 'Cateraar', event_date: '2027-06-01',
  city: 'Rijswijk', status: 'sent', created_at: '2026-12-31T08:15:00Z',
  updated_at: '2026-12-31T08:15:00Z', conversation_id: 93, is_viewed: false, view_version: '1',
};
const viewed = { package_request_id: row.package_request_id, view_version: '1', acknowledged_version: '1', is_viewed: true };

test('only the top-level package discriminator selects a package', () => {
  for (const ordinary of [{ request_id: 2, offering_id: 42 }, { package_id: 4 }, { type: 'package' },
    { request_type: 'deal', package_request_id: 'pr_5' }, { lead_id: 1, request: row }]) {
    assert.equal(isPackageRequest(ordinary), false);
  }
  assert.equal(isPackageRequest(row), true);
});

test('customer requests and vendor leads are taken from the correct envelope list', () => {
  for (const key of ['leads', 'requests']) {
    const mixed = [{ id: 123 }, row];
    assert.deepEqual(requestRows({ other: [row], [key]: mixed }, key), mixed);
    assert.deepEqual(requestRows({ other: [row], [key]: [] }, key), []);
    assert.deepEqual(requestRows(mixed, key), mixed);
  }
});

test('same package and conversation can have separate requests, including old statuses', () => {
  const older = { ...row, package_request_id: 'pr_201', updated_at: '2025-01-01', status: 'closed', conversation_id: null };
  const read = { ...row, package_request_id: 'pr_300', updated_at: '2027-01-01', is_viewed: true };
  const mixed = [read, older, { request_id: 7, status: 'sent' }, row];
  assert.deepEqual(packageHistory(mixed), [row, older, read]);
  assert.equal(mixed[0], read);
});

test('only an exact acknowledgement of the displayed version can clear a badge', () => {
  const newer = { ...row, view_version: '2' };
  assert.equal(confirmedView(row, viewed), true);
  assert.equal(confirmedView(row, { ...viewed, is_viewed: false }), false);
  assert.equal(confirmedView(row, { ...viewed, view_version: '2', is_viewed: false }), false);
  assert.equal(confirmedView(row, { ...viewed, acknowledged_version: '0' }), false);
  assert.equal(confirmedView(row, { ...viewed, package_request_id: 'pr_1' }), false);
  assert.equal(displayedRevision([newer], row), undefined);
  assert.equal(displayedRevision([newer], newer), newer);
});

test('package badges respect server state even with old local read marks', () => {
  assert.equal(unseen(row, requestVersion(row)), true);
  assert.equal(unseen({ ...row, is_viewed: true }), false);
  const ordinary = { request_id: 1, status: 'sent' };
  assert.equal(unseen(ordinary, requestVersion(ordinary)), false);
  assert.equal(unseen({ ...ordinary, status: 'accepted' }, requestVersion(ordinary)), true);
});
