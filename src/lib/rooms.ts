// Shared bills on the server: who may join, as whom, and what they may change.
// Storage is passed in (room-store.ts), so all of this can be tested by itself.

import { cleanCore, guestMay, reduceCore, type BillCore, type CoreAction } from './bill-core';
import { cleanName, sameName, similarName } from './names';

export interface Room {
  code: string;
  version: number;
  /** Fingerprint of the host's phone. */
  host: string;
  /** Person on the bill -> fingerprint of the one phone that holds that place. */
  seats: Record<string, string>;
  core: BillCore;
}

export interface RoomStore {
  get(code: string): Promise<Room | null>;
  /** Save only if the stored version is still `expected` (0: must not exist yet). */
  put(room: Room, expected: number): Promise<boolean>;
}

/** What one phone is told about a shared bill. */
export interface RoomView {
  code: string;
  version: number;
  restaurant: string;
  people: { id: string; name: string; taken: boolean }[];
  you: { host: boolean; personId?: string };
  /** The bill itself, only for people who have joined. */
  core?: BillCore;
}

export type RoomProblem = 'missing' | 'bad' | 'forbidden' | 'taken' | 'same-name' | 'similar-name' | 'busy' | 'full';

export class RoomError extends Error {
  constructor(
    public problem: RoomProblem,
    message: string,
    public person?: { id: string; name: string; taken: boolean },
  ) {
    super(message);
  }
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1: easy to read out
export const isCode = (v: unknown): v is string => typeof v === 'string' && /^[A-HJ-NP-Z2-9]{6}$/.test(v);

/** Accepts a typed code or a pasted link. */
export function readCode(text: string): string | null {
  const fromLink = /\/join\/([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(text)?.[1];
  const code = (fromLink ?? text.replace(/[\s-]/g, '')).toUpperCase();
  return isCode(code) ? code : null;
}

const seatOf = (room: Room, device: string) => Object.keys(room.seats).find((id) => room.seats[id] === device);

export function viewOf(room: Room, device: string): RoomView {
  const personId = seatOf(room, device);
  const host = room.host === device;
  return {
    code: room.code,
    version: room.version,
    restaurant: room.core.bill.restaurant,
    people: room.core.people.map((p) => ({ id: p.id, name: p.name, taken: p.id in room.seats })),
    you: { host, personId },
    ...(host || personId ? { core: room.core } : {}),
  };
}

/** Load, change and save, starting again if someone else saved in between. */
async function change(store: RoomStore, code: string, fn: (room: Room) => Room): Promise<Room> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const room = await store.get(code);
    if (!room) throw new RoomError('missing', 'No open bill has that code. Check it, or ask for a new link.');
    const next = fn(room);
    if (next === room) return room;
    const saved = { ...next, version: room.version + 1 };
    if (await store.put(saved, room.version)) return saved;
    await new Promise((r) => setTimeout(r, 10 + Math.random() * 40 * (attempt + 1)));
  }
  throw new RoomError('busy', 'Lots of people are changing this bill. Try again.');
}

export async function createRoom(store: RoomStore, device: string, input: { core: unknown; personId: unknown }): Promise<Room> {
  const core = cleanCore(input.core);
  const personId = core?.people.find((p) => p.id === input.personId)?.id;
  // Better to refuse than to share a bill with lines missing.
  const sent = input.core as BillCore;
  if (!core || !personId || core.bill.items.length !== sent.bill.items?.length || core.bill.charges.length !== sent.bill.charges?.length || core.people.length !== sent.people?.length) throw new RoomError('bad', 'This bill could not be shared.');
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => LETTERS[n % 32]).join('');
    const room: Room = { code, version: 1, host: device, seats: { [personId]: device }, core };
    if (await store.put(room, 0)) return room;
  }
  throw new RoomError('busy', 'Could not make a code. Try again.');
}

/**
 * Take a place on the bill. One phone holds one place, one place belongs to one
 * phone, and no two people share a name. Joining again just returns your place.
 */
export function joinRoom(
  store: RoomStore,
  code: string,
  device: string,
  who: { personId?: unknown; name?: unknown; notSame?: unknown; newId: string },
): Promise<Room> {
  return change(store, code, (room) => {
    if (seatOf(room, device)) return room;
    const { people } = room.core;
    const card = (p: { id: string; name: string }) => ({ id: p.id, name: p.name, taken: p.id in room.seats });

    if (who.personId !== undefined) {
      const person = people.find((p) => p.id === who.personId);
      if (!person) throw new RoomError('bad', 'That person is no longer on the bill.');
      if (person.id in room.seats) throw new RoomError('taken', `${person.name} has already joined from another phone.`, card(person));
      return { ...room, seats: { ...room.seats, [person.id]: device } };
    }

    const name = cleanName(who.name);
    if (!name) throw new RoomError('bad', 'Enter your name, so others know who you are.');
    const same = sameName(people, name);
    if (same) throw new RoomError('same-name', `${same.name} is already on this bill.`, card(same));
    const similar = who.notSame === true ? undefined : similarName(people, name);
    if (similar) throw new RoomError('similar-name', `${similar.name} is already on this bill.`, card(similar));
    if (people.length >= 60) throw new RoomError('full', 'This bill is full.');
    return {
      ...room,
      seats: { ...room.seats, [who.newId]: device },
      core: reduceCore(room.core, { type: 'addPerson', id: who.newId, name }),
    };
  });
}

/** Give up a place, so its owner can join from another phone. The host can free anyone's; others only their own. */
export function freeSeat(store: RoomStore, code: string, device: string, personId: unknown): Promise<Room> {
  return change(store, code, (room) => {
    if (typeof personId !== 'string' || !(personId in room.seats)) return room;
    if (room.host !== device && room.seats[personId] !== device) throw new RoomError('forbidden', 'Only the host can do that.');
    return { ...room, seats: Object.fromEntries(Object.entries(room.seats).filter(([id]) => id !== personId)) };
  });
}

export function changeRoom(store: RoomStore, code: string, device: string, actions: unknown): Promise<Room> {
  if (!Array.isArray(actions) || actions.length > 300 || actions.some((a) => !a || typeof a !== 'object')) {
    throw new RoomError('bad', 'That change could not be understood.');
  }
  return change(store, code, (room) => {
    const host = room.host === device;
    const me = seatOf(room, device);
    if (!host && !me) throw new RoomError('forbidden', "You're no longer on this bill. Join again.");
    let core = room.core;
    for (const a of actions as CoreAction[]) {
      // Things may have moved on since the tap, e.g. someone else became the payer. Skip those.
      if (!host && !guestMay(core, me!, a)) continue;
      let next: BillCore | null;
      try {
        next = cleanCore(reduceCore(core, a));
      } catch {
        next = null;
      }
      if (!next) throw new RoomError('bad', 'That change could not be understood.');
      core = next;
    }
    const left = new Set(core.people.map((p) => p.id));
    return { ...room, core, seats: Object.fromEntries(Object.entries(room.seats).filter(([id]) => left.has(id))) };
  });
}
