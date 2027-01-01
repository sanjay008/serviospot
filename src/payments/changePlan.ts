import type { ApiRecord } from '@/api/types';
import { checkoutUrlOf, mollieReturnUrl, openMollieCheckout, paymentIdOf, paymentStatusOf } from '@/payments/mollie';
import { planChangeOf, refundedCentsOf, withPlanTrial, type PlanChange } from '@/payments/subscription';

export type ChangePlanResult = {
  status: 'saved' | 'paid' | 'failed' | 'pending' | 'preview';
  change: PlanChange;
  reply: ApiRecord;
  refundedCents: number;
};

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pollMolliePayment(
  paymentId: string,
  verify: (body: { payment_id: string }) => Promise<ApiRecord>,
) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const reply = await verify({ payment_id: paymentId });
    const status = paymentStatusOf(reply);
    if (status === 'paid' || status === 'authorized') return { status: 'paid' as const, reply };
    if (['failed', 'expired', 'canceled', 'cancelled'].includes(status)) return { status: 'failed' as const, reply };
    await wait(1500);
  }
  return { status: 'pending' as const, reply: {} as ApiRecord };
}

export async function previewPlanChange(
  plan: string,
  change: (body: { plan: string; redirect_url: string; preview: 1 }) => Promise<ApiRecord>,
) {
  const reply = await change({ plan, redirect_url: mollieReturnUrl(), preview: 1 });
  return { reply, change: withPlanTrial(planChangeOf(reply), reply) };
}

export async function applyPlanChange(
  plan: string,
  change: (body: { plan: string; redirect_url: string }) => Promise<ApiRecord>,
  verify: (body: { payment_id: string }) => Promise<ApiRecord>,
  launch: (url: string) => Promise<unknown> = openMollieCheckout,
): Promise<ChangePlanResult> {
  const reply = await change({ plan, redirect_url: mollieReturnUrl() });
  const parsed = planChangeOf(reply);
  const checkoutUrl = checkoutUrlOf(reply);
  const paymentId = paymentIdOf(reply);
  const refundedCents = refundedCentsOf(reply);
  if (!checkoutUrl) return { status: 'saved', change: parsed, reply, refundedCents };
  await launch(checkoutUrl);
  if (!paymentId) return { status: 'pending', change: parsed, reply, refundedCents };
  const paid = await pollMolliePayment(paymentId, verify);
  return { status: paid.status, change: parsed, reply: paid.reply, refundedCents: refundedCents || refundedCentsOf(paid.reply) };
}

export async function applyResume(
  resume: () => Promise<ApiRecord>,
  verify: (body: { payment_id: string }) => Promise<ApiRecord>,
): Promise<ChangePlanResult> {
  const reply = await resume();
  const parsed = planChangeOf(reply);
  const checkoutUrl = checkoutUrlOf(reply);
  const paymentId = paymentIdOf(reply);
  if (!checkoutUrl) return { status: 'saved', change: parsed, reply, refundedCents: refundedCentsOf(reply) };
  await openMollieCheckout(checkoutUrl);
  if (!paymentId) return { status: 'pending', change: parsed, reply, refundedCents: 0 };
  const paid = await pollMolliePayment(paymentId, verify);
  return { status: paid.status, change: parsed, reply: paid.reply, refundedCents: refundedCentsOf(paid.reply) };
}
