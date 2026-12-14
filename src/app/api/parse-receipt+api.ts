// Server-only route: reads a photo of a bill with Claude and returns a Bill.
// Runs on the Expo dev server (and later on EAS Hosting), so the API key
// never ships inside the app.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

import type { Bill } from '@/lib/types';

const ReceiptSchema = z.object({
  is_receipt: z.boolean().describe('False if the image is not a restaurant/shop bill.'),
  restaurant: z.string().describe('Name of the restaurant or place that issued the bill; empty if not visible.'),
  currency: z.string().describe('ISO 4217 code, e.g. INR, USD, EUR. Infer from symbols/location if needed.'),
  date: z.string().nullable().describe('Bill date as YYYY-MM-DD, or null.'),
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().describe('Quantity ordered; 1 if not shown.'),
      line_total: z.number().describe('Amount for this line (quantity x unit price) in major units, as printed.'),
      category: z.enum(['food', 'alcohol', 'other']).describe('alcohol for beer, wine, spirits, cocktails; food for dishes and soft drinks.'),
      diet: z.enum(['veg', 'nonveg', 'unknown']).describe('nonveg if it contains meat, fish or egg; veg if clearly vegetarian; drinks are veg.'),
    }),
  ),
  charges: z.array(
    z.object({
      label: z.string().describe('As printed, e.g. "CGST 2.5%", "VAT 20%", "Service charge".'),
      kind: z.enum(['tax', 'service', 'discount', 'other']),
      amount: z.number().describe('Major units. Negative for discounts.'),
      applies_to: z
        .enum(['all', 'food', 'alcohol'])
        .describe('What this charge is calculated on. In India, GST is usually on food and VAT on liquor.'),
    }),
  ),
  printed_total: z.number().nullable().describe('Grand total payable as printed, in major units; null if not visible.'),
});

const PROMPT = `Read this bill and extract it exactly as printed.
- List every ordered line as an item. Do not include subtotal, tax, service charge, discount, round-off or total lines as items.
- Put taxes, service charges and discounts in charges. Ignore "round off" lines (the app handles rounding).
- If a tax is printed separately for food and liquor sections, set applies_to accordingly.
- Use numbers only for amounts (no currency symbols or thousands separators).
- If text is unreadable, give your best reading rather than skipping the line.`;

const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

const client = new Anthropic();

export async function POST(request: Request) {
  let body: { imageBase64?: string; mediaType?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  if (!body.imageBase64) return Response.json({ error: 'No image was sent.' }, { status: 400 });
  const mediaType: MediaType = MEDIA_TYPES.includes(body.mediaType as MediaType)
    ? (body.mediaType as MediaType)
    : 'image/jpeg';

  try {
    const response = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'medium', format: betaZodOutputFormat(ReceiptSchema) },
      // If a request is declined, retry automatically on a fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: body.imageBase64 } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    });

    if (response.stop_reason === 'refusal') {
      return Response.json({ error: 'The bill could not be read. Try another photo.' }, { status: 422 });
    }
    const parsed = response.parsed_output;
    if (!parsed) return Response.json({ error: 'The bill could not be read. Try another photo.' }, { status: 422 });
    if (!parsed.is_receipt || parsed.items.length === 0) {
      return Response.json({ error: "That doesn't look like a bill. Try a clearer photo of the whole bill." }, { status: 422 });
    }

    const minor = (n: number) => Math.round(n * 100);
    const bill: Bill = {
      restaurant: parsed.restaurant || 'Restaurant',
      currency: /^[A-Z]{3}$/.test(parsed.currency) ? parsed.currency : 'INR',
      date: parsed.date ?? undefined,
      items: parsed.items.map((i, n) => ({
        id: `i${n + 1}`,
        name: i.name,
        quantity: i.quantity > 0 ? Math.round(i.quantity) : 1,
        amount: Math.max(0, minor(i.line_total)),
        category: i.category,
        diet: i.diet,
      })),
      charges: parsed.charges.map((c, n) => ({
        id: `c${n + 1}`,
        label: c.label,
        kind: c.kind,
        amount: c.kind === 'discount' ? -Math.abs(minor(c.amount)) : minor(c.amount),
        appliesTo: c.applies_to,
      })),
      printedTotal: parsed.printed_total === null ? undefined : minor(parsed.printed_total),
    };
    return Response.json({ bill });
  } catch (error) {
    // CredentialsError: no key configured at all. AuthenticationError: key was rejected.
    if (error instanceof Anthropic.CredentialsError || error instanceof Anthropic.AuthenticationError) {
      return Response.json(
        {
          error:
            'Photo reading is not set up yet: the server has no valid Anthropic API key. ' +
            'Add ANTHROPIC_API_KEY to the .env file and restart the server, or use "Try a sample bill".',
        },
        { status: 503 },
      );
    }
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ error: 'Too many bills at once. Try again in a moment.' }, { status: 429 });
    }
    if (error instanceof Anthropic.APIError) {
      console.error('Claude API error', error.status, error.message);
      return Response.json({ error: 'The bill reader had a problem. Try again.' }, { status: 502 });
    }
    console.error(error);
    return Response.json({ error: 'Something went wrong reading the bill.' }, { status: 500 });
  }
}
