import assert from 'node:assert/strict';
import test from 'node:test';
import { recoveryFailure, ticketIdentity } from '../src/api/accountRecovery.ts';
import { fieldErrorsOf } from '../src/api/fieldErrors.ts';

for (const path of ['login_new', 'api/login_new', 'login_new2', 'api/login_new2']) {
  test(path + ' blocks deletion signals before authentication', () => {
    assert.equal(recoveryFailure(path, 403, null).status, 403);
    assert.equal(recoveryFailure(path, 200, { status_code: 403 }).status, 403);
    assert.equal(recoveryFailure(path, 200, { data: { account_deleted: true } }).status, 403);
    assert.equal(recoveryFailure(path, 200, { status: true, data: { user: {} } }), null);
  });
}
test('company lookup errors do not trigger account recovery', () => {
  assert.equal(recoveryFailure('api/company_login', 403, { status_code: 403 }), null);
});
test('deletion requires explicit server confirmation', () => {
  const path = 'api/serviospot/deleteAccount';
  const success = { status: true, data: { account_deleted: true } };
  assert.equal(recoveryFailure(path, 200, success), null);
  assert.ok(recoveryFailure(path, 201, success));
  assert.ok(recoveryFailure(path, 200, { status: true, data: {} }));
  assert.ok(recoveryFailure(path, 200, { ...success, status: false }));
});
test('edited ticket details keep only the selected contact method', () => {
  assert.deepEqual(ticketIdentity(' user@example.com ', '31'), {
    login_detail: 'user@example.com', email: 'user@example.com', phone: '', country_code: '',
  });
  assert.deepEqual(ticketIdentity('+31 6 1234 5678', '31'), {
    login_detail: '+31612345678', email: '', phone: '612345678', country_code: '31',
  });
  assert.equal(ticketIdentity('06 12345678', '31').login_detail, '+31612345678');
  assert.equal(ticketIdentity('+91 9876543210', '31').country_code, '91');
  assert.equal(ticketIdentity('bad@', '31'), null);
  assert.equal(ticketIdentity(''), null);
});
test('contact response requires ticket number and retains nested validation errors', () => {
  const path = 'serviospot/contactAdmin';
  assert.equal(recoveryFailure(path, 201, { status: true, data: { ticket_number: 'ST-00001' } }), null);
  assert.ok(recoveryFailure(path, 201, { status: true, data: {} }));
  const reply = { status: false, status_code: 422, data: { errors: { login_detail: ['Invalid'], message: 'Required' } } };
  assert.equal(recoveryFailure(path, 422, reply).status, 422);
  assert.deepEqual(fieldErrorsOf(reply), { login_detail: 'Invalid', message: 'Required' });
});
