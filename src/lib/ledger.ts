// Groups, shared expenses and who owes whom. Pure functions, no storage or UI.
// Everyone's money is an integer number of paise, and for every entry the
// amounts paid and the amounts owed both add up to the entry's amount.

import { allocate } from './split';

export const ME = 'me';

export interface Friend {
  id: string;
  name: string;
  upi?: string;
  /** A payment page of their own, e.g. a Razorpay.me or PayPal.Me link. */
  payLink?: string;
  noAlcohol?: boolean;
  vegOnly?: boolean;
}

export type GroupKind = 'trip' | 'home' | 'couple' | 'office' | 'friends' | 'other';

export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  currency: string;
  memberIds: string[];
  /** Work out the fewest payments instead of who-owes-whom per expense. */
  simplify: boolean;
  /** Used to fill in new expenses. */
  defaultSplit?: { mode: SplitMode; values: Record<string, number> };
  createdAt: string;
  deletedAt?: string;
}

export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares' | 'adjust';
export type Repeat = 'weekly' | 'fortnightly' | 'monthly' | 'yearly';

export const CATEGORIES = [
  'Food', 'Groceries', 'Rent', 'Electricity', 'Wi-Fi', 'Travel', 'Fuel', 'Stay', 'Shopping', 'Fun', 'Gifts', 'Health', 'Other',
] as const;
export type ExpenseCategory = (typeof CATEGORIES)[number];

export interface Entry {
  id: string;
  kind: 'expense' | 'payment';
  groupId?: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  /** Set when it was paid in another currency and converted. */
  original?: { currency: string; amount: number; rate: number };
  /** YYYY-MM-DD */
  date: string;
  paid: Record<string, number>;
  owed: Record<string, number>;
  split?: { mode: SplitMode; values: Record<string, number> };
  note?: string;
  method?: string;
  photo?: string;
  /** For bills split by dish: what each person had. */
  lines?: { personId: string; label: string; amount: number }[];
  repeat?: { every: Repeat; next: string; day: number };
  comments: { id: string; text: string; at: string }[];
  history: { at: string; text: string }[];
  createdAt: string;
  deletedAt?: string;
}

export interface Ledger {
  version: 1;
  friends: Friend[];
  groups: Group[];
  entries: Entry[];
  me: { name: string; upi?: string };
}

export const emptyLedger: Ledger = { version: 1, friends: [], groups: [], entries: [], me: { name: 'You' } };

const total = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);

// ------------------------------------------------------------- splitting

/**
 * Work out what each person owes.
 * equal: values ignored. exact: paise each. percent: percent each (must total 100).
 * shares: any weights. adjust: extra paise on top of an equal split of the rest.
 */
export function splitAmount(
  amount: number,
  mode: SplitMode,
  ids: string[],
  values: Record<string, number> = {},
): { owed: Record<string, number>; problem?: string } {
  const none = (problem: string) => ({ owed: {}, problem });
  if (ids.length === 0) return none('Choose at least one person.');
  const v = (id: string) => values[id] ?? 0;
  const ones = Object.fromEntries(ids.map((id) => [id, 1]));
  const sum = ids.reduce((s, id) => s + v(id), 0);
  if (mode !== 'adjust' && mode !== 'equal' && ids.some((id) => v(id) < 0)) return none("Amounts can't be negative.");
  switch (mode) {
    case 'equal':
      return { owed: allocate(amount, ones) };
    case 'exact':
      if (sum !== amount) return none(`${sum < amount ? 'Left to assign' : 'Too much by'}: ${(Math.abs(amount - sum) / 100).toFixed(2)}`);
      return { owed: Object.fromEntries(ids.filter((id) => v(id) > 0).map((id) => [id, v(id)])) };
    case 'percent':
      if (Math.abs(sum - 100) > 0.001) return none(`Percentages add up to ${Number(sum.toFixed(2))}%, not 100%.`);
      return { owed: allocate(amount, Object.fromEntries(ids.map((id) => [id, v(id)]))) };
    case 'shares':
      if (sum <= 0) return none('Give at least one person a share.');
      return { owed: allocate(amount, Object.fromEntries(ids.map((id) => [id, v(id)]))) };
    case 'adjust': {
      if (sum > amount) return none('The adjustments are more than the total.');
      const rest = allocate(amount - sum, ones);
      const owed = Object.fromEntries(ids.map((id) => [id, (rest[id] ?? 0) + v(id)]));
      if (Object.values(owed).some((o) => o < 0)) return none('That adjustment is bigger than their share.');
      return { owed };
    }
  }
}

/** An entry is sound when it is whole paise and both sides add up. */
export function checkEntry(e: Pick<Entry, 'amount' | 'paid' | 'owed'>): string | null {
  const all = [e.amount, ...Object.values(e.paid), ...Object.values(e.owed)];
  if (all.some((n) => !Number.isSafeInteger(n) || n < 0)) return 'Amounts must be whole paise and not negative.';
  if (e.amount <= 0) return 'Enter an amount.';
  if (total(e.paid) !== e.amount) return `Payments add up to ${(total(e.paid) / 100).toFixed(2)}, not ${(e.amount / 100).toFixed(2)}.`;
  if (total(e.owed) !== e.amount) return "Shares don't add up to the total.";
  return null;
}

// -------------------------------------------------------------- balances

/** `from` owes `to`. */
export interface Debt {
  from: string;
  to: string;
  amount: number;
  currency: string;
}

const live = (entries: Entry[]) => entries.filter((e) => !e.deletedAt);

/** Paid minus owed for each person, per currency. Positive: gets money back. */
export function netBalances(entries: Entry[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const e of live(entries)) {
    const net = (out[e.currency] ??= {});
    for (const [id, a] of Object.entries(e.paid)) net[id] = (net[id] ?? 0) + a;
    for (const [id, a] of Object.entries(e.owed)) net[id] = (net[id] ?? 0) - a;
  }
  return out;
}

/** Settle one set of balances: match who owes most with who is owed most. At most n - 1 payments. */
export function settle(net: Record<string, number>, currency: string): Debt[] {
  const byName = (a: [string, number], b: [string, number]) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1);
  const owes = Object.entries(net).filter(([, v]) => v < 0).map(([k, v]): [string, number] => [k, -v]);
  const gets = Object.entries(net).filter(([, v]) => v > 0);
  const out: Debt[] = [];
  while (owes.length && gets.length) {
    owes.sort(byName);
    gets.sort(byName);
    const amount = Math.min(owes[0][1], gets[0][1]);
    out.push({ from: owes[0][0], to: gets[0][0], amount, currency });
    owes[0][1] -= amount;
    gets[0][1] -= amount;
    if (owes[0][1] === 0) owes.shift();
    if (gets[0][1] === 0) gets.shift();
  }
  return out;
}

/** Who owes whom, keeping each debt between the people who actually shared the expense. */
export function pairDebts(entries: Entry[]): Debt[] {
  const pairs: Record<string, number> = {}; // "currency|a|b" with a < b: a owes b
  for (const e of live(entries)) {
    const net = netBalances([e])[e.currency];
    const gets = Object.fromEntries(Object.entries(net).filter(([, v]) => v > 0));
    // Hand out each debt from what is still uncovered, so both sides stay exact.
    const left = { ...gets };
    for (const [from, v] of Object.entries(net)) {
      if (v >= 0) continue;
      for (const [to, a] of Object.entries(allocate(-v, left))) {
        if (a === 0) continue;
        left[to] -= a;
        const [x, y, sign] = from < to ? [from, to, 1] : [to, from, -1];
        const key = JSON.stringify([e.currency, x, y]);
        pairs[key] = (pairs[key] ?? 0) + a * sign;
      }
    }
  }
  return Object.entries(pairs)
    .filter(([, v]) => v !== 0)
    .map(([key, v]) => {
      const [currency, a, b] = JSON.parse(key) as string[];
      return v > 0 ? { from: a, to: b, amount: v, currency } : { from: b, to: a, amount: -v, currency };
    });
}

export function groupDebts(ledger: Ledger, group: Group): Debt[] {
  const entries = ledger.entries.filter((e) => e.groupId === group.id);
  if (!group.simplify) return pairDebts(entries);
  return Object.entries(netBalances(entries)).flatMap(([currency, net]) => settle(net, currency));
}

export interface FriendBalance {
  /** Undefined for expenses outside any group. */
  groupId?: string;
  currency: string;
  /** Positive: they owe me. */
  amount: number;
}

/** Where I stand with one friend: one line per group and currency. */
export function friendBalances(ledger: Ledger, friendId: string): FriendBalance[] {
  const out: FriendBalance[] = [];
  const add = (debts: Debt[], groupId?: string) => {
    for (const d of debts) {
      if (d.from === friendId && d.to === ME) out.push({ groupId, currency: d.currency, amount: d.amount });
      if (d.from === ME && d.to === friendId) out.push({ groupId, currency: d.currency, amount: -d.amount });
    }
  };
  for (const g of ledger.groups) if (!g.deletedAt) add(groupDebts(ledger, g), g.id);
  add(pairDebts(ledger.entries.filter((e) => !e.groupId)));
  return out;
}

export function sumByCurrency(list: { currency: string; amount: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of list) out[b.currency] = (out[b.currency] ?? 0) + b.amount;
  for (const k of Object.keys(out)) if (out[k] === 0) delete out[k];
  return out;
}

export function myTotals(ledger: Ledger): { owed: Record<string, number>; owe: Record<string, number> } {
  const all = ledger.friends.flatMap((f) => friendBalances(ledger, f.id));
  return {
    owed: sumByCurrency(all.filter((b) => b.amount > 0)),
    owe: sumByCurrency(all.filter((b) => b.amount < 0).map((b) => ({ ...b, amount: -b.amount }))),
  };
}

// ------------------------------------------------------------- recurring

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function today(now = new Date()): string {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The next date after `date`. `day` is the original day of the month, so the 31st comes back after February. */
export function nextDate(date: string, every: Repeat, day: number): string {
  const [y, m, d] = date.split('-').map(Number);
  if (every === 'weekly' || every === 'fortnightly') {
    const t = new Date(Date.UTC(y, m - 1, d + (every === 'weekly' ? 7 : 14)));
    return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  const [ny, nm] = every === 'yearly' ? [y + 1, m] : m === 12 ? [y + 1, 1] : [y, m + 1];
  return iso(ny, nm, Math.min(day, daysIn(ny, nm)));
}

/** Add every repeat that has come due. Returns the same ledger if none has. */
export function addDueRepeats(ledger: Ledger, now: string, newId: () => string): Ledger {
  const added: Entry[] = [];
  const entries = ledger.entries.map((e) => {
    if (!e.repeat || e.deletedAt || e.repeat.next > now) return e;
    let next = e.repeat.next;
    for (let i = 0; next <= now && i < 400; i++) {
      added.push({
        ...e,
        id: newId(),
        date: next,
        repeat: undefined,
        comments: [],
        createdAt: new Date().toISOString(),
        history: [{ at: new Date().toISOString(), text: `Added automatically (repeats ${e.repeat.every})` }],
      });
      next = nextDate(next, e.repeat.every, e.repeat.day);
    }
    return { ...e, repeat: { ...e.repeat, next } };
  });
  return added.length ? { ...ledger, entries: [...entries, ...added] } : ledger;
}

// --------------------------------------------------------------- history

/** What changed between two versions of an entry, in words. */
export function describeChange(before: Entry, after: Entry): string {
  const money = (e: Entry) => `${e.currency} ${(e.amount / 100).toFixed(2)}`;
  const parts: string[] = [];
  if (before.description !== after.description) parts.push(`renamed "${before.description}" to "${after.description}"`);
  if (money(before) !== money(after)) parts.push(`amount ${money(before)} to ${money(after)}`);
  if (before.date !== after.date) parts.push(`date ${before.date} to ${after.date}`);
  if (before.category !== after.category) parts.push(`category to ${after.category}`);
  const same = (a: Record<string, number>, b: Record<string, number>) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] ?? 0) === (b[k] ?? 0));
  if (!same(before.paid, after.paid)) parts.push('who paid');
  if (!same(before.owed, after.owed)) parts.push('how it is split');
  if ((before.note ?? '') !== (after.note ?? '')) parts.push('note');
  if (before.repeat?.every !== after.repeat?.every) parts.push(after.repeat ? `repeats ${after.repeat.every}` : 'stopped repeating');
  return parts.length ? `Changed: ${parts.join(', ')}` : 'Saved without changes';
}

// --------------------------------------------------- search, totals, files

export function searchEntries(ledger: Ledger, query: string): Entry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const name = (id: string) => (id === ME ? 'you' : (ledger.friends.find((f) => f.id === id)?.name ?? ''));
  return live(ledger.entries)
    .filter((e) => {
      const text = [
        e.description, e.category, e.note, e.date, (e.amount / 100).toFixed(2),
        ledger.groups.find((g) => g.id === e.groupId)?.name,
        ...Object.keys({ ...e.paid, ...e.owed }).map(name),
        ...e.comments.map((c) => c.text),
        ...(e.lines ?? []).map((l) => l.label),
      ].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort(newestFirst);
}

export const newestFirst = (a: Entry, b: Entry) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1);

/** My own share of spending, by category or by month. Payments between friends aren't spending. */
export function mySpending(entries: Entry[], currency: string, by: 'category' | 'month'): { key: string; amount: number }[] {
  const out: Record<string, number> = {};
  for (const e of live(entries)) {
    if (e.kind !== 'expense' || e.currency !== currency || !e.owed[ME]) continue;
    const key = by === 'category' ? e.category : e.date.slice(0, 7);
    out[key] = (out[key] ?? 0) + e.owed[ME];
  }
  const list = Object.entries(out).map(([key, amount]) => ({ key, amount }));
  return by === 'category' ? list.sort((a, b) => b.amount - a.amount) : list.sort((a, b) => (a.key < b.key ? -1 : 1));
}

export function toCsv(ledger: Ledger, entries: Entry[]): string {
  const ids = [ME, ...ledger.friends.map((f) => f.id)].filter((id) => entries.some((e) => id in e.paid || id in e.owed));
  const name = (id: string) => (id === ME ? ledger.me.name : (ledger.friends.find((f) => f.id === id)?.name ?? id));
  const cell = (v: string) => {
    // A leading = + - @ would run as a formula in Excel. Numbers are safe.
    const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = [['Date', 'Group', 'Description', 'Category', 'Currency', 'Cost', ...ids.map(name)]];
  for (const e of live(entries).sort((a, b) => -newestFirst(a, b))) {
    rows.push([
      e.date, ledger.groups.find((g) => g.id === e.groupId)?.name ?? '', e.description,
      e.kind === 'payment' ? 'Payment' : e.category, e.currency, (e.amount / 100).toFixed(2),
      ...ids.map((id) => (((e.paid[id] ?? 0) - (e.owed[id] ?? 0)) / 100).toFixed(2)),
    ]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

/** Read a backup file. Throws with a readable message if it isn't one of ours. */
export function parseBackup(text: string): Ledger {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Dutch It backup.");
  }
  const l = data as Ledger;
  if (!l || l.version !== 1 || !Array.isArray(l.friends) || !Array.isArray(l.groups) || !Array.isArray(l.entries) || typeof l.me?.name !== 'string') {
    throw new Error("That file isn't a Dutch It backup.");
  }
  const known = new Set([ME, ...l.friends.map((f) => f.id)]);
  const groups = new Set(l.groups.map((g) => g.id));
  for (const e of l.entries) {
    const people = e && e.paid && e.owed ? Object.keys({ ...e.paid, ...e.owed }) : [];
    if (!people.length || checkEntry(e) || people.some((p) => !known.has(p)) || (e.groupId && !groups.has(e.groupId)) || !Array.isArray(e.comments) || !Array.isArray(e.history)) {
      throw new Error('This backup is damaged: one of its expenses does not add up. Nothing was changed.');
    }
  }
  return l;
}
