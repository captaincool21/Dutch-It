import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '../app/api/checkout+api';
import { isPayLink } from './checkout';

const realFetch = globalThis.fetch;
let sent: { url: string; init: RequestInit }[] = [];
const answer = (body: unknown, status = 200) => {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return Response.json(body, { status });
  }) as unknown as typeof fetch;
};
const order = (body: unknown) => POST(new Request('https://app.test/api/checkout', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  sent = [];
  process.env.RAZORPAY_KEY_ID = 'rzp_test_fake';
  process.env.RAZORPAY_KEY_SECRET = 'fake';
  answer({ id: 'plink_abc12345', short_url: 'https://rzp.io/i/x', status: 'created', amount_paid: 0 });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  jest.restoreAllMocks();
});

describe('payment page route', () => {
  it('opens a page that shows only the chosen way to pay', async () => {
    const res = await order({ amount: 70702, method: 'wallet', note: 'Dinner', returnTo: 'dutchit://settle' });
    expect(await res.json()).toEqual({ id: 'plink_abc12345', url: 'https://rzp.io/i/x', test: true });
    const body = JSON.parse(String(sent[0].init.body));
    expect(body).toMatchObject({ amount: 70702, currency: 'INR', callback_url: 'https://app.test/api/paid' });
    expect(body.options.checkout.config.display.blocks.chosen.instruments).toEqual([{ method: 'wallet' }]);
  });
  it('never sends people to an address from the request', async () => {
    await order({ amount: 500, method: 'card', returnTo: 'https://evil.test' });
    expect(JSON.parse(String(sent[0].init.body)).callback_url).toBeUndefined();
  });
  it('refuses live or missing keys without calling Razorpay', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_live_x';
    expect((await order({ amount: 500, method: 'card' })).status).toBe(503);
    delete process.env.RAZORPAY_KEY_ID;
    expect((await order({ amount: 500, method: 'card' })).status).toBe(503);
    expect(sent).toHaveLength(0);
  });
  it('refuses bad amounts, methods and ids', async () => {
    for (const bad of [{ amount: 1.5, method: 'card' }, { amount: 99, method: 'card' }, { amount: 1e9, method: 'card' }, { amount: 500, method: 'x' }, null]) {
      expect((await order(bad)).status).toBe(400);
    }
    expect((await GET(new Request('https://app.test/api/checkout?id=../orders'))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
  it('reports paid only when Razorpay says so, and hides its errors', async () => {
    const check = () => GET(new Request('https://app.test/api/checkout?id=plink_abc12345'));
    expect(await (await check()).json()).toMatchObject({ paid: false });
    answer({ status: 'paid', amount_paid: 500 });
    expect(await (await check()).json()).toMatchObject({ paid: true, amount: 500 });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    answer({ error: { description: 'secret detail' } }, 401);
    const failed = await check();
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('secret');
  });
});

it('accepts only https payment pages', () => {
  expect(isPayLink('https://razorpay.me/@asha')).toBe(true);
  for (const bad of ['http://razorpay.me/a', 'javascript:alert(1)', 'https://localhost', 'razorpay.me']) expect(isPayLink(bad)).toBe(false);
});
