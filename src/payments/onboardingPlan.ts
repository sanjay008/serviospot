import type { ApiRecord, PlanName } from '@/api/types';
import { checkoutUrlOf, mollieReturnUrl, openMollieCheckout, paymentIdOf, paymentPlanOf, paymentStatusOf } from './mollie';

export function checkoutMode(data: unknown) {
  const mode = String((data as ApiRecord | undefined)?.payment ?? '').trim().toLowerCase();
  if (mode === 'mollie' || mode === 'live') return 'checkout';
  return mode === 'preview' ? 'preview' : 'unavailable';
}

export type Checkout = { id: string; url: string; plan: Exclude<PlanName, 'free'> };

export async function confirmPlanPayment(
  plan: Checkout['plan'],
  pending: { current: Checkout | null },
  create: (body: { plan: Checkout['plan']; redirect_url: string }) => Promise<ApiRecord>,
  verify: (body: { payment_id: string }) => Promise<ApiRecord>,
) {
  const check = async (checkout: Checkout) => {
    const reply = await verify({ payment_id: checkout.id });
    const status = paymentStatusOf(reply);
    const confirmedPlan = paymentPlanOf(reply);
    if (confirmedPlan && confirmedPlan !== plan) return 'mismatch';
    if (status === 'paid' || status === 'authorized') return 'confirmed';
    if (['failed', 'expired', 'canceled', 'cancelled'].includes(status)) {
      pending.current = null;
      return 'failed';
    }
    return status === 'open' ? 'open' : 'pending';
  };

  // A retry should check the original payment before reopening its checkout.
  if (pending.current) {
    if (pending.current.plan !== plan) return 'mismatch';
    const result = await check(pending.current);
    if (result !== 'open') return result;
  } else {
    const reply = await create({ plan, redirect_url: mollieReturnUrl() });
    const id = paymentIdOf(reply);
    const url = checkoutUrlOf(reply);
    if (!id || !url.startsWith('https://')) return 'invalid';
    pending.current = { id, url, plan };
  }
  const checkout = pending.current;
  await openMollieCheckout(checkout.url);
  return check(checkout);
}
