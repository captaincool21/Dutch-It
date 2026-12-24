// The part of a bill that everyone sees, and the only ways to change it.
// The app and the server run the same code, so a change made on two phones at
// once is applied twice in order instead of one phone overwriting the other.
// Every change can safely be applied again, in case a reply gets lost.

import { sameName } from './names';
import { shareEverythingWithEveryone, shareWithEveryone } from './split';
import type { Bill, BillItem, Charge, Offer, Person, Shares } from './types';

export interface BillCore {
  bill: Bill;
  people: Person[];
  shares: Shares;
  /** Who paid the restaurant, so everyone else knows whom to pay back. */
  payerId?: string;
  /** The payer's UPI ID, for one-tap payment links. */
  payerUpi?: string;
  /** How much each person has paid the payer back so far. */
  paidBack: Record<string, number>;
}

export type CoreAction =
  | { type: 'updateBill'; patch: Partial<Omit<Bill, 'items' | 'charges'>> }
  | { type: 'updateItem'; id: string; patch: Partial<BillItem> }
  | { type: 'addItem'; id: string }
  | { type: 'removeItem'; id: string }
  | { type: 'updateCharge'; id: string; patch: Partial<Charge> }
  | { type: 'addCharge'; id: string }
  | { type: 'removeCharge'; id: string }
  | { type: 'setPeople'; people: Person[] }
  | { type: 'addPerson'; id: string; name: string }
  | { type: 'updatePerson'; id: string; patch: Partial<Person> }
  | { type: 'removePerson'; id: string }
  | { type: 'setShare'; itemId: string; personId: string; on: boolean }
  | { type: 'shareWithEveryone'; itemId: string }
  | { type: 'shareEverything' }
  | { type: 'setPayer'; personId: string }
  | { type: 'setPayerUpi'; upi: string }
  | { type: 'setPaidBack'; personId: string; amount: number };

const omit = <T,>(o: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

export function reduceCore(s: BillCore, a: CoreAction): BillCore {
  const bill = (patch: Partial<Bill>): BillCore => ({ ...s, bill: { ...s.bill, ...patch } });
  switch (a.type) {
    case 'updateBill':
      return bill({ ...a.patch, items: s.bill.items, charges: s.bill.charges });
    case 'updateItem':
      return bill({ items: s.bill.items.map((i) => (i.id === a.id ? { ...i, ...a.patch, id: i.id } : i)) });
    case 'addItem':
      if (s.bill.items.some((i) => i.id === a.id)) return s;
      return bill({ items: [...s.bill.items, { id: a.id, name: 'New item', quantity: 1, amount: 0, category: 'food', diet: 'unknown' }] });
    case 'removeItem':
      return { ...bill({ items: s.bill.items.filter((i) => i.id !== a.id) }), shares: omit(s.shares, a.id) };
    case 'updateCharge':
      return bill({ charges: s.bill.charges.map((c) => (c.id === a.id ? { ...c, ...a.patch, id: c.id } : c)) });
    case 'addCharge':
      if (s.bill.charges.some((c) => c.id === a.id)) return s;
      return bill({ charges: [...s.bill.charges, { id: a.id, label: 'Tax', kind: 'tax', amount: 0, appliesTo: 'all' }] });
    case 'removeCharge':
      return bill({ charges: s.bill.charges.filter((c) => c.id !== a.id) });
    case 'setPeople':
      return { bill: s.bill, people: a.people, shares: {}, paidBack: {} };
    case 'addPerson': {
      const name = a.name.trim();
      if (!name || s.people.some((p) => p.id === a.id) || sameName(s.people, name)) return s;
      return { ...s, people: [...s.people, { id: a.id, name, noAlcohol: false, vegOnly: false }] };
    }
    case 'updatePerson':
      return { ...s, people: s.people.map((p) => (p.id === a.id ? { ...p, ...a.patch, id: p.id } : p)) };
    case 'removePerson': {
      const wasPayer = s.payerId === a.id;
      return {
        ...s,
        people: s.people.filter((p) => p.id !== a.id),
        shares: Object.fromEntries(Object.entries(s.shares).map(([item, m]) => [item, omit(m, a.id)])),
        payerId: wasPayer ? undefined : s.payerId,
        payerUpi: wasPayer ? undefined : s.payerUpi,
        paidBack: wasPayer ? {} : omit(s.paidBack, a.id),
      };
    }
    case 'setShare': {
      const others = omit(s.shares[a.itemId] ?? {}, a.personId);
      return { ...s, shares: { ...s.shares, [a.itemId]: a.on ? { ...others, [a.personId]: 1 } : others } };
    }
    case 'shareWithEveryone': {
      const item = s.bill.items.find((i) => i.id === a.itemId);
      return item ? { ...s, shares: { ...s.shares, [item.id]: shareWithEveryone(item, s.people) } } : s;
    }
    case 'shareEverything':
      return { ...s, shares: shareEverythingWithEveryone(s.bill.items, s.people) };
    case 'setPayer':
      return s.payerId === a.personId ? s : { ...s, payerId: a.personId, payerUpi: undefined, paidBack: {} };
    case 'setPayerUpi':
      return { ...s, payerUpi: a.upi };
    case 'setPaidBack':
      return { ...s, paidBack: a.amount > 0 ? { ...s.paidBack, [a.personId]: a.amount } : omit(s.paidBack, a.personId) };
    default:
      return s;
  }
}

/** What someone who joined may change: their own dishes, preferences and payment. The host may change anything. */
export function guestMay(s: BillCore, me: string, a: CoreAction): boolean {
  switch (a.type) {
    case 'setShare':
      return a.personId === me;
    case 'updatePerson':
      return a.id === me && Object.keys(a.patch ?? {}).every((k) => k === 'noAlcohol' || k === 'vegOnly');
    case 'setPayer':
      return a.personId === me && !s.payerId;
    case 'setPayerUpi':
      return s.payerId === me;
    case 'setPaidBack':
      return a.personId === me || s.payerId === me;
    default:
      return false;
  }
}

// ------------------------------------------------------------- checking

const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9][\w-]{0,39}$/.test(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const money = (v: unknown) => (Number.isSafeInteger(v) && Math.abs(v as number) <= 1e10 ? (v as number) : 0);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T => (list.includes(v as T) ? (v as T) : list[0]);
const list = (v: unknown, max: number): Record<string, unknown>[] => {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v : [])
    .filter((x) => x && typeof x === 'object' && isId(x.id) && !seen.has(x.id) && !!seen.add(x.id))
    .slice(0, max);
};

/** Rebuild a bill from untrusted data, keeping only what belongs there. Null if it isn't a bill. */
export function cleanCore(input: unknown): BillCore | null {
  const s = input as BillCore | null;
  if (!s || typeof s !== 'object' || !s.bill || typeof s.bill !== 'object') return null;
  const b = s.bill;
  const items = list(b.items, 200).map((i): BillItem => ({
    id: i.id as string,
    name: str(i.name, 80),
    quantity: Number.isFinite(i.quantity) ? Math.min(Math.max(i.quantity as number, 0), 10000) : 1,
    amount: money(i.amount),
    category: oneOf(i.category, ['food', 'alcohol', 'other'] as const),
    diet: oneOf(i.diet, ['unknown', 'veg', 'nonveg'] as const),
  }));
  const charges = list(b.charges, 40).map((c): Charge => ({
    id: c.id as string,
    label: str(c.label, 80),
    kind: oneOf(c.kind, ['tax', 'service', 'discount', 'other'] as const),
    amount: money(c.amount),
    appliesTo: oneOf(c.appliesTo, ['all', 'food', 'alcohol'] as const),
  }));
  const people = list(s.people, 60).map((p): Person => ({
    id: p.id as string,
    name: str(p.name, 40).trim() || 'Someone',
    noAlcohol: p.noAlcohol === true,
    vegOnly: p.vegOnly === true,
    ...(p.treated === true ? { treated: true } : {}),
  }));
  const known = new Set(people.map((p) => p.id));
  const shares: Shares = Object.fromEntries(
    items.map((i) => [
      i.id,
      Object.fromEntries(
        Object.entries(s.shares?.[i.id] ?? {}).filter(([p, w]) => known.has(p) && Number.isInteger(w) && w > 0 && w <= 100),
      ),
    ]),
  );
  const offer: Offer | null =
    b.offer && typeof b.offer === 'object' && money(b.offer.value) >= 0
      ? {
          mode: oneOf(b.offer.mode, ['off', 'percent', 'paid'] as const),
          value: b.offer.mode === 'percent' ? Math.min(money(b.offer.value), 10000) : money(b.offer.value),
          appliesTo: oneOf(b.offer.appliesTo, ['all', 'food', 'alcohol'] as const),
        }
      : null;
  const payerId = isId(s.payerId) && known.has(s.payerId) ? s.payerId : undefined;
  return {
    bill: {
      restaurant: str(b.restaurant, 80),
      currency: /^[A-Z]{3}$/.test(b.currency) ? b.currency : 'INR',
      ...(typeof b.date === 'string' ? { date: b.date.slice(0, 40) } : {}),
      items,
      charges,
      ...(b.printedTotal === undefined || b.printedTotal === null ? {} : { printedTotal: money(b.printedTotal) }),
      ...(offer ? { offer } : {}),
    },
    people,
    shares,
    ...(payerId ? { payerId, payerUpi: str(s.payerUpi, 320) } : {}),
    paidBack: Object.fromEntries(Object.entries(s.paidBack ?? {}).filter(([p, v]) => known.has(p) && money(v) > 0)),
  };
}
