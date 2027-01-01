import test from 'node:test';
import assert from 'node:assert/strict';
import { handleOnboardingReturn, runOnboardingCheckout } from '../src/payments/onboardingReturn.ts';

for (const status of ['paid', 'pending', 'failed']) {
  test('Mollie return waits for verification when status is ' + status, async () => {
    const payment = runOnboardingCheckout(() => new Promise(() => {}), async (launch) => {
      await launch('https://example.org');
      return { status };
    });
    const verification = handleOnboardingReturn();
    assert.equal(handleOnboardingReturn(), verification);
    assert.equal(await verification, status === 'paid');
    assert.equal((await payment).status, status);
    assert.equal(handleOnboardingReturn(), undefined);
  });
}

test('browser completion works without a Router event', async () => {
  const payment = await runOnboardingCheckout(async () => {}, async (launch) => {
    await launch('https://example.org');
    return { status: 'paid' };
  });
  assert.equal(payment.status, 'paid');
  assert.equal(handleOnboardingReturn(), undefined);
});
