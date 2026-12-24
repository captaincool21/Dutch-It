// The app's side of shared bills: talks to src/app/api/room+api.ts.

import { getRandomBytes } from 'expo-crypto';

import type { BillCore, CoreAction } from './bill-core';
import type { RoomProblem, RoomView } from './rooms';
import { load, save } from './storage';

export type RoomReply = RoomView & { url: string };

export class RoomCallError extends Error {
  constructor(
    message: string,
    /** Undefined when the server could not be reached or had a problem: worth trying again. */
    public problem?: RoomProblem,
    public person?: { id: string; name: string; taken: boolean },
  ) {
    super(message);
  }
}

const KEY = 'dutchit.device.v1';
let device: string | null = null;

/** A secret made once on this phone. It is what makes joining twice give you the same place. */
function deviceKey(): string {
  device ??= load(KEY);
  if (!device) {
    device = Array.from(getRandomBytes(24), (b) => b.toString(16).padStart(2, '0')).join('');
    save(KEY, device);
  }
  return device;
}

async function call<T>(path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-dutchit-device': deviceKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new RoomCallError("Couldn't reach the shared bill. Check your internet connection.");
  }
  const reply = await res.json().catch(() => null);
  if (!res.ok || !reply) {
    // "busy" can be tried again, like a lost connection.
    const problem = reply?.problem === 'busy' ? undefined : reply?.problem;
    throw new RoomCallError(reply?.error ?? `The shared bill had a problem (${res.status}).`, problem, reply?.person);
  }
  return reply as T;
}

const URL = '/api/room';
export const createSharedBill = (core: BillCore, personId: string) => call<RoomReply>(URL, { do: 'create', core, personId });
export const readSharedBill = (code: string, version?: number) =>
  call<RoomReply | { same: true }>(`${URL}?code=${code}${version ? `&version=${version}` : ''}`);
export const joinSharedBill = (code: string, who: { personId?: string; name?: string; notSame?: boolean }) =>
  call<RoomReply>(URL, { do: 'join', code, ...who });
export const freePlace = (code: string, personId: string) => call<RoomReply>(URL, { do: 'free', code, personId });
export const changeSharedBill = (code: string, actions: CoreAction[]) => call<RoomReply>(URL, { do: 'change', code, actions });
