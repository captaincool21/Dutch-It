// Creates a Razorpay hosted payment page and reports whether it was paid.
//
// Test keys only, on purpose. Razorpay pays the owner of the keys, so with live
// keys a friend's money would land in the app owner's account, not the friend's.
// Passing it on needs Razorpay Route (or similar), with every payee verified.

const API = 'https://api.razorpay.com/v1/payment_links';
const METHODS = ['upi', 'card', 'wallet', 'netbanking'];
const MAX = 100_000_00; // Rs 1 lakh, in paise

function auth(): { header: string } | { error: Response } {
  const id = process.env.RAZORPAY_KEY_ID ?? '';
  const secret = process.env.RAZORPAY_KEY_SECRET ?? '';
  if (!id || !secret) {
    return { error: Response.json({ error: "Card, wallet and net banking payments aren't set up yet." }, { status: 503 }) };
  }
  if (!id.startsWith('rzp_test_')) {
    return { error: Response.json({ error: 'Live payments are switched off until payouts to friends are set up.' }, { status: 503 }) };
  }
  return { header: `Basic ${btoa(`${id}:${secret}`)}` };
}

async function razorpay(path: string, header: string, init?: RequestInit) {
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: header, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    console.error('Razorpay', res.status, body?.error?.description);
    throw new Error('Razorpay refused the request.');
  }
  return body;
}

const failed = () => Response.json({ error: 'The payment page could not be opened. Try again.' }, { status: 502 });

export async function POST(request: Request) {
  const a = auth();
  if ('error' in a) return a.error;
  const order = await request.json().catch(() => null);
  const amount = order?.amount;
  if (!Number.isInteger(amount) || amount < 100 || amount > MAX || !METHODS.includes(order?.method)) {
    return Response.json({ error: 'The amount must be between ₹1 and ₹1,00,000.' }, { status: 400 });
  }
  // Only ever send people back into this app, never to an address someone passed in.
  const back = typeof order.returnTo === 'string' && /^dutchit:\/\/[\w/?=&.%-]*$/.test(order.returnTo) ? order.returnTo : null;
  const callback = back ? { callback_url: `${new URL(request.url).origin}/api/paid`, callback_method: 'get' } : {};
  try {
    const link = await razorpay('', a.header, {
      method: 'POST',
      body: JSON.stringify({
        amount,
        currency: 'INR',
        description: String(order.note ?? 'Dutch It').slice(0, 200),
        reminder_enable: false,
        ...callback,
        // Show only the way of paying that was chosen in the app.
        options: {
          checkout: {
            config: {
              display: {
                blocks: { chosen: { name: 'Pay with', instruments: [{ method: order.method }] } },
                sequence: ['block.chosen'],
                preferences: { show_default_blocks: false },
              },
            },
          },
        },
      }),
    });
    return Response.json({ id: link.id, url: link.short_url, test: true });
  } catch {
    return failed();
  }
}

export async function GET(request: Request) {
  const a = auth();
  if ('error' in a) return a.error;
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!/^plink_[A-Za-z0-9]{6,40}$/.test(id)) return Response.json({ error: 'Unknown payment.' }, { status: 400 });
  try {
    const link = await razorpay(`/${id}`, a.header);
    return Response.json({ paid: link.status === 'paid', status: link.status, amount: link.amount_paid });
  } catch {
    return failed();
  }
}
