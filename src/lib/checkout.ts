// Asks our server route for a hosted payment page (Razorpay), and later whether it was paid.
// The Razorpay keys stay on the server; the app only ever sees the page's address.

export type CheckoutMethod = 'upi' | 'card' | 'wallet' | 'netbanking';

export interface Checkout {
  id: string;
  url: string;
  /** Test keys: the page works end to end but no real money moves. */
  test: boolean;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error("Couldn't reach the payment server. Check your internet connection.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error ?? `The payment server had a problem (${res.status}).`);
  return body as T;
}

export const startCheckout = (order: { amount: number; method: CheckoutMethod; note: string; returnTo?: string }) =>
  call<Checkout>('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
  });

export const checkoutStatus = (id: string) =>
  call<{ paid: boolean; status: string; amount: number }>(`/api/checkout?id=${encodeURIComponent(id)}`);

/** A payment page must be a normal https address. */
export function isPayLink(link: string): boolean {
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(link.trim());
}
