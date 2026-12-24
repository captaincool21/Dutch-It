// Where shared bills are kept: Upstash Redis when its keys are set. While
// developing without keys they stay in this computer's memory.
// Bills delete themselves two weeks after the last change.

import type { Room, RoomStore } from './rooms';

const KEEP_SECONDS = 14 * 24 * 60 * 60;

export interface Store extends RoomStore {
  /** Count one use of `key`; false once it is over `limit` within `seconds`. */
  allow(key: string, limit: number, seconds: number): Promise<boolean>;
}

const SAVE = `
local now = redis.call('GET', KEYS[1])
local version = 0
if now then version = cjson.decode(now).version end
if version ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;
const COUNT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;

function redisStore(url: string, token: string): Store {
  const run = async (...command: (string | number)[]) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(command.map(String)),
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || body.error) throw new Error(`Store: ${res.status} ${body?.error ?? ''}`);
    return body.result;
  };
  return {
    async get(code) {
      const found = await run('GET', `room:${code}`);
      return found ? (JSON.parse(found) as Room) : null;
    },
    async put(room, expected) {
      return (await run('EVAL', SAVE, 1, `room:${room.code}`, expected, JSON.stringify(room), KEEP_SECONDS)) === 1;
    },
    async allow(key, limit, seconds) {
      return (await run('EVAL', COUNT, 1, `count:${key}`, seconds)) <= limit;
    },
  };
}

export function memoryStore(): Store {
  const rooms = new Map<string, string>();
  const counts = new Map<string, { n: number; until: number }>();
  return {
    async get(code) {
      const found = rooms.get(code);
      return found ? JSON.parse(found) : null;
    },
    async put(room, expected) {
      const found = rooms.get(room.code);
      if ((found ? (JSON.parse(found) as Room).version : 0) !== expected) return false;
      rooms.set(room.code, JSON.stringify(room));
      return true;
    },
    async allow(key, limit, seconds) {
      const old = counts.get(key);
      const c = old && old.until > Date.now() ? old : { n: 0, until: Date.now() + seconds * 1000 };
      counts.set(key, { ...c, n: c.n + 1 });
      return c.n + 1 <= limit;
    },
  };
}

/** Null when sharing hasn't been set up on a live server. */
export function openStore(): Store | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return redisStore(url, token);
  if (process.env.NODE_ENV === 'production') return null;
  const g = globalThis as { dutchItRooms?: Store };
  return (g.dutchItRooms ??= memoryStore());
}
