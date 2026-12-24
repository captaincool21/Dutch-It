import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { guestMay, reduceCore, type BillCore, type CoreAction } from '@/lib/bill-core';
import { changeSharedBill, readSharedBill, RoomCallError, type RoomReply } from '@/lib/room-client';
import type { RoomView } from '@/lib/rooms';
import type { BillSource, PickedImage } from '@/lib/scan';
import { load, save } from '@/lib/storage';
import type { Bill, Person } from '@/lib/types';

// One "split session" = one bill being split by one group of people. It lives
// on this phone until it is shared. Then the server's copy is the real one:
// taps show at once here, are sent on, and everyone's changes are fetched.

export interface SharedRoom {
  code: string;
  url: string;
  version: number;
  host: boolean;
  /** When it was opened here. Joining again starts a new connection. */
  openedAt: number;
  /** Which person on the bill is holding this phone. */
  me?: string;
  /** People who have joined from their own phone. */
  joined: string[];
  /** The server's copy, and the changes made here that it hasn't confirmed yet. */
  base: BillCore;
  pending: CoreAction[];
}

/** What only this phone knows about a bill. Kept for shared bills, so reopening one doesn't save it twice. */
interface LocalNotes {
  /** The saved group this bill belongs to, if one was chosen. */
  groupId?: string;
  /** Set once the split has been added to the balances, so it isn't added twice. */
  savedAs?: string;
  /** Who each person on this bill is in the saved ledger. */
  ledgerIds?: Record<string, string>;
  /** Payments already copied into the balances: person -> the entry and its amount. */
  recorded?: Record<string, { entryId: string; amount: number }>;
  /** How each person paid, e.g. "Cash", if it was marked on this phone. */
  methods?: Record<string, string>;
}

export interface SessionState extends Omit<BillCore, 'bill'>, LocalNotes {
  bill: Bill | null;
  /** The photo, shown while checking what was read. Never leaves this phone. */
  receipt?: PickedImage;
  source?: BillSource;
  /** Why the bill could not be read automatically, if it couldn't. */
  note?: string;
  room?: SharedRoom;
}

type Action =
  | Exclude<CoreAction, { type: 'addItem' | 'addCharge' | 'addPerson' | 'setPeople' | 'setShare' }>
  | { type: 'addItem' }
  | { type: 'addCharge' }
  | { type: 'addPerson'; name: string }
  | { type: 'toggleShare'; itemId: string; personId: string }
  | { type: 'start'; bill: Bill; source: BillSource; receipt?: PickedImage; note?: string }
  | { type: 'useGroup'; groupId: string; people: Person[] }
  | { type: 'saved'; entryId: string; ledgerIds: Record<string, string> }
  | { type: 'recorded'; personId: string; entryId: string; amount: number }
  | { type: 'method'; personId: string; method: string }
  | { type: 'openRoom'; view: RoomReply; notes: LocalNotes; fresh: boolean; at: number }
  | { type: 'synced'; view: RoomView; sent: number }
  | { type: 'reset' };

type Inner = Action | { type: 'core'; action: CoreAction };

let counter = 0;
export const newId = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const initial: SessionState = { bill: null, people: [], shares: {}, paidBack: {} };

const pickCore = (s: BillCore): BillCore => ({
  bill: s.bill, people: s.people, shares: s.shares, payerId: s.payerId, payerUpi: s.payerUpi, paidBack: s.paidBack,
});
export const coreOf = (s: SessionState): BillCore | null => (s.bill ? pickCore({ ...s, bill: s.bill }) : null);

function apply(state: SessionState, action: CoreAction): SessionState {
  const core = coreOf(state);
  if (!core) return state;
  const { room } = state;
  if (room && !room.host && !(room.me && guestMay(core, room.me, action))) return state;
  const next = { ...state, ...reduceCore(core, action) };
  return room ? { ...next, room: { ...room, pending: [...room.pending, action] } } : next;
}

const joinedIn = (view: RoomView) => view.people.filter((p) => p.taken).map((p) => p.id);

function reducer(state: SessionState, action: Inner): SessionState {
  switch (action.type) {
    case 'start':
      return { ...initial, bill: action.bill, receipt: action.receipt, source: action.source, note: action.note };
    case 'useGroup':
      return {
        ...apply(state, { type: 'setPeople', people: action.people }),
        groupId: action.groupId, payerId: undefined, payerUpi: undefined, savedAs: undefined, ledgerIds: undefined, recorded: undefined, methods: undefined,
      };
    case 'saved':
      return { ...state, savedAs: action.entryId, ledgerIds: action.ledgerIds };
    case 'recorded':
      return { ...state, recorded: { ...state.recorded, [action.personId]: { entryId: action.entryId, amount: action.amount } } };
    case 'method':
      return { ...state, methods: { ...state.methods, [action.personId]: action.method } };
    case 'toggleShare':
      return apply(state, {
        type: 'setShare', itemId: action.itemId, personId: action.personId, on: !state.shares[action.itemId]?.[action.personId],
      });
    case 'openRoom': {
      const { view } = action;
      if (!view.core) return state;
      // Keep the photo and notes when this is the bill already on screen.
      const keep = action.fresh || state.room?.code === view.code ? state : initial;
      return {
        ...keep, ...action.notes, ...pickCore(view.core),
        room: { code: view.code, url: view.url, version: view.version, host: view.you.host, me: view.you.personId, joined: joinedIn(view), base: view.core, pending: [], openedAt: action.at },
      };
    }
    case 'synced': {
      const { room } = state;
      if (!room || room.code !== action.view.code || !action.view.core) return state;
      const pending = room.pending.slice(action.sent);
      // A slow reply can arrive after a newer one. Keep the newer copy.
      const newer = action.view.version >= room.version;
      const base = newer ? action.view.core : room.base;
      const core = pending.reduce(
        (c, a) => (room.host || (room.me && guestMay(c, room.me, a)) ? reduceCore(c, a) : c),
        base,
      );
      return {
        ...state, ...pickCore(core),
        room: newer
          ? { ...room, pending, base, version: action.view.version, host: action.view.you.host, me: action.view.you.personId, joined: joinedIn(action.view) }
          : { ...room, pending },
      };
    }
    case 'reset':
      return initial;
    case 'core':
      return apply(state, action.action);
    default:
      return state;
  }
}

// ------------------------------------------- shared bills opened on this phone

export interface OpenBill extends LocalNotes {
  code: string;
  restaurant: string;
  at: string;
}
const BILLS_KEY = 'dutchit.bills.v1';
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

/** Shared bills this phone has open, newest first. The server forgets them after two weeks. */
export function openBills(): OpenBill[] {
  try {
    const list = JSON.parse(load(BILLS_KEY) ?? '[]') as OpenBill[];
    return list.filter((b) => Date.now() - Date.parse(b.at) < TWO_WEEKS);
  } catch {
    return [];
  }
}
export function forgetBill(code: string) {
  save(BILLS_KEY, JSON.stringify(openBills().filter((b) => b.code !== code)));
}
function rememberBill(bill: OpenBill) {
  try {
    save(BILLS_KEY, JSON.stringify([bill, ...openBills().filter((b) => b.code !== bill.code)].slice(0, 20)));
  } catch {
    // Only a shortcut on the home screen is lost.
  }
}

// --------------------------------------------------------------------- provider

interface Session {
  state: SessionState;
  dispatch: (a: Action) => void;
  /** Show a shared bill on this phone. `fresh`: the bill on screen has just been shared. */
  openRoom: (view: RoomReply, fresh?: boolean) => void;
  /** Something the person should know about the connection. */
  syncProblem: { text: string; gone: boolean } | null;
}
const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, send] = useReducer(reducer, initial);
  const [syncProblem, setSyncProblem] = useState<Session['syncProblem']>(null);

  const dispatch = useCallback((a: Action) => {
    switch (a.type) {
      case 'addItem':
        return send({ type: 'core', action: { type: 'addItem', id: newId('i') } });
      case 'addCharge':
        return send({ type: 'core', action: { type: 'addCharge', id: newId('c') } });
      case 'addPerson':
        return send({ type: 'core', action: { type: 'addPerson', id: newId('p'), name: a.name } });
      case 'start':
      case 'reset':
        setSyncProblem(null);
        return send(a);
      case 'toggleShare':
      case 'useGroup':
      case 'saved':
      case 'recorded':
      case 'method':
      case 'openRoom':
      case 'synced':
        return send(a);
      default:
        return send({ type: 'core', action: a });
    }
  }, []);

  const openRoom = useCallback((view: RoomReply, fresh = false) => {
    const known = openBills().find((b) => b.code === view.code);
    const notes: LocalNotes = known
      ? { groupId: known.groupId, savedAs: known.savedAs, ledgerIds: known.ledgerIds, recorded: known.recorded, methods: known.methods }
      : {};
    setSyncProblem(null);
    send({ type: 'openRoom', view, notes, fresh, at: Date.now() });
  }, []);

  const { room, groupId, savedAs, ledgerIds, recorded, methods } = state;
  const code = room?.code;
  const restaurant = state.bill?.restaurant ?? '';
  useEffect(() => {
    if (code) rememberBill({ code, restaurant, at: new Date().toISOString(), groupId, savedAs, ledgerIds, recorded, methods });
  }, [code, restaurant, groupId, savedAs, ledgerIds, recorded, methods]);

  // Send changes and fetch other people's, one request at a time.
  const latest = useRef(room);
  useEffect(() => {
    latest.current = room;
  }, [room]);
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    if (!code) return;
    let stopped = false;
    let busy = false;
    let quiet = 0; // checks in a row that found nothing new
    let timer: ReturnType<typeof setTimeout> | undefined;

    const plan = (ms: number) => {
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(step, ms);
    };
    const step = async () => {
      const now = latest.current;
      if (stopped || busy || !now || now.code !== code) return;
      if (AppState.currentState === 'background') return;
      busy = true;
      let wait = quiet > 40 ? 15000 : 3000;
      const batch = now.pending.slice(0, 200);
      try {
        const view = batch.length ? await changeSharedBill(code, batch) : await readSharedBill(code, now.version);
        if (stopped) return;
        if ('same' in view) {
          quiet++;
        } else if (!view.core) {
          stopped = true;
          setSyncProblem({ text: "You're no longer on this bill. The host may have removed you or freed your place. Join again to carry on.", gone: true });
          return;
        } else {
          quiet = 0;
          send({ type: 'synced', view, sent: batch.length });
        }
        setSyncProblem(null);
      } catch (e) {
        if (stopped) return;
        const problem = e instanceof RoomCallError ? e.problem : undefined;
        if (problem === 'missing' || problem === 'forbidden') {
          stopped = true;
          setSyncProblem({
            text: problem === 'missing' ? 'This shared bill has expired. What you see is the last copy.' : "You're no longer on this bill. Join again to carry on.",
            gone: true,
          });
          return;
        }
        if (problem === 'bad' && batch.length) {
          // The server refused these changes for good, so go back to its copy.
          const fresh = await readSharedBill(code).catch(() => null);
          if (stopped) return;
          if (fresh && !('same' in fresh)) send({ type: 'synced', view: fresh, sent: batch.length });
          setSyncProblem({ text: 'Your last change could not be saved. Try it again.', gone: false });
        } else {
          setSyncProblem({
            text: batch.length ? "You're offline. Your changes will be sent when you're back." : "Can't reach the shared bill. Trying again…",
            gone: false,
          });
        }
        wait = 5000;
      } finally {
        busy = false;
        if (!stopped) plan(wait);
      }
    };
    wake.current = () => {
      if (!busy) plan(300);
    };
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        quiet = 0;
        if (!busy) plan(0);
      }
    });
    plan(0);
    return () => {
      stopped = true;
      clearTimeout(timer);
      listener.remove();
    };
  }, [code, room?.openedAt]);

  const waiting = room?.pending.length ?? 0;
  useEffect(() => {
    if (waiting) wake.current();
  }, [waiting, room?.version]);

  const value = useMemo(() => ({ state, dispatch, openRoom, syncProblem }), [state, dispatch, openRoom, syncProblem]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
