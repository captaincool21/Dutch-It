// Shared bills. Each phone sends its own secret key in a header; only a
// fingerprint of it is stored, and it is never shown to anyone else.

import { openStore, type Store } from '@/lib/room-store';
import { changeRoom, createRoom, freeSeat, isCode, joinRoom, RoomError, viewOf, type Room, type RoomProblem } from '@/lib/rooms';

// Live, a request can arrive under the one-off address of a deploy, which would tie
// links to that version. Always hand out the fixed address (the same as `origin` in app.json).
const siteOf = (request: Request) =>
  process.env.NODE_ENV === 'production' ? 'https://dutchit.expo.app' : new URL(request.url).origin;

const STATUS: Record<RoomProblem, number> = {
  missing: 404, bad: 400, forbidden: 403, taken: 409, 'same-name': 409, 'similar-name': 409, busy: 503, full: 409,
};
const refuse = (status: number, error: string, more: object = {}) => Response.json({ error, ...more }, { status });

async function fingerprint(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function handle(request: Request, work: (store: Store, device: string, limit: (what: string, max: number) => Promise<void>) => Promise<Response>) {
  const store = openStore();
  if (!store) return refuse(503, "Joining from other phones isn't set up on the server yet.");
  const key = request.headers.get('x-dutchit-device') ?? '';
  if (!/^[\w-]{32,100}$/.test(key)) return refuse(400, 'Update the app and try again.');
  const from = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  const limit = async (what: string, max: number) => {
    // A whole table can share one Wi-Fi address, so these are generous.
    if (!(await store.allow(`${what}:${(await fingerprint(from)).slice(0, 24)}`, max, 3600))) {
      throw new RoomError('busy', 'Too many tries. Wait a while and try again.');
    }
  };
  try {
    return await work(store, await fingerprint(key), limit);
  } catch (e) {
    if (e instanceof RoomError) {
      // Slow down anyone guessing codes.
      if (e.problem === 'missing') {
        try {
          await limit('miss', 100);
        } catch {
          return refuse(429, 'Too many wrong codes. Try again in an hour.');
        }
      }
      return refuse(STATUS[e.problem], e.message, { problem: e.problem, person: e.person });
    }
    console.error('Shared bill', e);
    return refuse(502, 'The shared bill could not be reached. Try again.');
  }
}

const reply = (request: Request, room: Room, device: string) =>
  Response.json({ ...viewOf(room, device), url: `${siteOf(request)}/join/${room.code}` }, { headers: { 'Cache-Control': 'no-store' } });

const missing = () => new RoomError('missing', 'No open bill has that code. Check it, or ask for a new link.');

export function GET(request: Request) {
  return handle(request, async (store, device) => {
    const query = new URL(request.url).searchParams;
    const code = query.get('code');
    const room = isCode(code) ? await store.get(code) : null;
    if (!room) throw missing();
    if (query.get('version') === String(room.version)) return Response.json({ same: true }, { headers: { 'Cache-Control': 'no-store' } });
    return reply(request, room, device);
  });
}

export function POST(request: Request) {
  return handle(request, async (store, device, limit) => {
    const text = await request.text();
    if (text.length > 200_000) return refuse(413, 'This bill is too big to share.');
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text) ?? {};
    } catch {
      return refuse(400, 'That request could not be read.');
    }
    if (body.do === 'create') {
      await limit('create', 60);
      return reply(request, await createRoom(store, device, { core: body.core, personId: body.personId }), device);
    }
    const { code } = body;
    if (!isCode(code)) throw missing();
    switch (body.do) {
      case 'join':
        return reply(
          request,
          await joinRoom(store, code, device, { personId: body.personId, name: body.name, notSame: body.notSame, newId: `p${crypto.randomUUID()}` }),
          device,
        );
      case 'free':
        return reply(request, await freeSeat(store, code, device, body.personId), device);
      case 'change':
        return reply(request, await changeRoom(store, code, device, body.actions), device);
      default:
        return refuse(400, 'That request could not be read.');
    }
  });
}
