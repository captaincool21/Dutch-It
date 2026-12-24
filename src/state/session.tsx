import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';

import { shareEverythingWithEveryone, shareWithEveryone } from '@/lib/split';
import type { BillSource, PickedImage } from '@/lib/scan';
import type { Bill, BillItem, Charge, Person, Shares } from '@/lib/types';

// One "split session" = one bill being split by one group of people.
// For now it lives on this phone only. Joining from other phones by share
// code needs a backend (Supabase) and comes next; the code is shown already
// so the flow is in place.

export interface SessionState {
  bill: Bill | null;
  /** The photo, shown while checking what was read. */
  receipt?: PickedImage;
  source?: BillSource;
  /** Why the bill could not be read automatically, if it couldn't. */
  note?: string;
  people: Person[];
  shares: Shares;
  code: string;
  /** Who paid the restaurant, so everyone else knows whom to pay back. */
  payerId?: string;
  /** The payer's UPI ID, for one-tap payment links. */
  payerUpi?: string;
  /** The saved group this bill belongs to, if one was chosen. */
  groupId?: string;
  /** Set once the split has been added to the group, so it isn't added twice. */
  savedAs?: string;
  /** Who each person on this bill is in the saved ledger. */
  ledgerIds?: Record<string, string>;
  /** People who have paid their share of this bill back. */
  paidBack?: Record<string, boolean>;
}

type Action =
  | { type: 'start'; bill: Bill; source: BillSource; receipt?: PickedImage; note?: string }
  | { type: 'updateBill'; patch: Partial<Omit<Bill, 'items' | 'charges'>> }
  | { type: 'updateItem'; id: string; patch: Partial<BillItem> }
  | { type: 'addItem' }
  | { type: 'removeItem'; id: string }
  | { type: 'updateCharge'; id: string; patch: Partial<Charge> }
  | { type: 'addCharge' }
  | { type: 'removeCharge'; id: string }
  | { type: 'addPerson'; name: string }
  | { type: 'useGroup'; groupId: string; people: Person[] }
  | { type: 'saved'; entryId: string; ledgerIds: Record<string, string> }
  | { type: 'paidBack'; personId: string }
  | { type: 'updatePerson'; id: string; patch: Partial<Person> }
  | { type: 'removePerson'; id: string }
  | { type: 'toggleShare'; itemId: string; personId: string }
  | { type: 'shareWithEveryone'; itemId: string }
  | { type: 'shareEverything' }
  | { type: 'setPayer'; personId: string }
  | { type: 'setPayerUpi'; upi: string }
  | { type: 'reset' };

let counter = 0;
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

const initial: SessionState = { bill: null, people: [], shares: {}, code: '' };

function withBill(state: SessionState, fn: (bill: Bill) => Bill): SessionState {
  return state.bill ? { ...state, bill: fn(state.bill) } : state;
}

function reducer(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case 'start':
      return { bill: action.bill, receipt: action.receipt, source: action.source, note: action.note, people: [], shares: {}, code: makeCode() };
    case 'updateBill':
      return withBill(state, (b) => ({ ...b, ...action.patch }));
    case 'updateItem':
      return withBill(state, (b) => ({
        ...b,
        items: b.items.map((i) => (i.id === action.id ? { ...i, ...action.patch } : i)),
      }));
    case 'addItem':
      return withBill(state, (b) => ({
        ...b,
        items: [...b.items, { id: newId('i'), name: 'New item', quantity: 1, amount: 0, category: 'food', diet: 'unknown' }],
      }));
    case 'removeItem': {
      const { [action.id]: _removed, ...shares } = state.shares;
      return { ...withBill(state, (b) => ({ ...b, items: b.items.filter((i) => i.id !== action.id) })), shares };
    }
    case 'updateCharge':
      return withBill(state, (b) => ({
        ...b,
        charges: b.charges.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)),
      }));
    case 'addCharge':
      return withBill(state, (b) => ({
        ...b,
        charges: [...b.charges, { id: newId('c'), label: 'Tax', kind: 'tax', amount: 0, appliesTo: 'all' }],
      }));
    case 'removeCharge':
      return withBill(state, (b) => ({ ...b, charges: b.charges.filter((c) => c.id !== action.id) }));
    case 'addPerson': {
      const name = action.name.trim();
      if (!name) return state;
      return { ...state, people: [...state.people, { id: newId('p'), name, noAlcohol: false, vegOnly: false }] };
    }
    case 'useGroup':
      return { ...state, groupId: action.groupId, people: action.people, shares: {}, payerId: undefined, payerUpi: undefined, savedAs: undefined, ledgerIds: undefined, paidBack: undefined };
    case 'saved':
      return { ...state, savedAs: action.entryId, ledgerIds: action.ledgerIds };
    case 'paidBack':
      return { ...state, paidBack: { ...state.paidBack, [action.personId]: true } };
    case 'updatePerson':
      return { ...state, people: state.people.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)) };
    case 'removePerson': {
      const shares: Shares = {};
      for (const [itemId, s] of Object.entries(state.shares)) {
        const { [action.id]: _removed, ...rest } = s;
        shares[itemId] = rest;
      }
      return {
        ...state,
        people: state.people.filter((p) => p.id !== action.id),
        shares,
        payerId: state.payerId === action.id ? undefined : state.payerId,
      };
    }
    case 'toggleShare': {
      const current = { ...(state.shares[action.itemId] ?? {}) };
      if (current[action.personId]) delete current[action.personId];
      else current[action.personId] = 1;
      return { ...state, shares: { ...state.shares, [action.itemId]: current } };
    }
    case 'shareWithEveryone': {
      const item = state.bill?.items.find((i) => i.id === action.itemId);
      if (!item) return state;
      return { ...state, shares: { ...state.shares, [item.id]: shareWithEveryone(item, state.people) } };
    }
    case 'shareEverything':
      if (!state.bill) return state;
      return { ...state, shares: shareEverythingWithEveryone(state.bill.items, state.people) };
    case 'setPayer':
      return { ...state, payerId: action.personId, payerUpi: undefined, paidBack: {} };
    case 'setPayerUpi':
      return { ...state, payerUpi: action.upi };
    case 'reset':
      return initial;
  }
}

const SessionContext = createContext<{ state: SessionState; dispatch: (a: Action) => void } | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
