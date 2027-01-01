// Android can deliver the deep link to Router before the browser promise settles.
let active: { returned: () => void; verified: Promise<boolean> } | undefined;

export function handleOnboardingReturn() {
  active?.returned();
  return active?.verified;
}

export async function runOnboardingCheckout<T extends { status: string }>(
  open: (url: string) => Promise<unknown>,
  apply: (launch: (url: string) => Promise<unknown>) => Promise<T>,
) {
  let signal!: () => void;
  let complete!: (success: boolean) => void;
  const returned = new Promise<void>((resolve) => { signal = resolve; });
  const verified = new Promise<boolean>((resolve) => { complete = resolve; });
  const checkout = { returned: signal, verified };
  let paid = false;
  try {
    const result = await apply((url) => {
      active = checkout;
      return Promise.race([open(url), returned]);
    });
    paid = result.status === 'paid';
    return result;
  } finally {
    complete(paid);
    if (active === checkout) active = undefined;
  }
}
