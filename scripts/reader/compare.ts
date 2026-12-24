// Compares what the reader got from a photo with what the bill really says. Pure functions.

import type { Bill } from '../../src/lib/types';

/** What a bill really says, typed in by a person. Money is in rupees, as printed. */
export interface Answer {
  /** Set to true by a person once everything below matches the paper bill. */
  checked: boolean;
  dishes: { name: string; qty: number; amount: number }[];
  /** Taxes, service charge, packing. Discounts are negative. Leave rounding out. */
  charges: { label: string; amount: number }[];
  /** The amount payable, as printed. */
  total: number | null;
}

/** letters: the print was misread. sorting: it was read, but taken for the wrong thing. */
export type Cause = 'letters' | 'sorting';
export interface Mistake {
  cause: Cause;
  text: string;
}

export interface Score {
  dishes: number;
  found: number;
  amounts: number;
  names: number;
  quantities: number;
  /** Things listed as dishes that aren't on the bill. */
  extra: number;
  charges: number;
  chargesRight: number;
  hasTotal: boolean;
  totalRead: boolean;
  /** Every amount is right, so the split would be right. */
  moneyRight: boolean;
  /** Names and quantities too: nothing to fix on the review screen. */
  perfect: boolean;
  mistakes: Mistake[];
}

const paise = (rupees: number) => Math.round(rupees * 100);
const rs = (p: number) => `₹${(p / 100).toFixed(2)}`;
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** 1 when the names are the same, 0 when nothing matches. */
export function likeness(a: string, b: string): number {
  const x = plain(a), y = plain(b);
  if (!x || !y) return 0;
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return 1 - row[y.length] / Math.max(x.length, y.length);
}

/** Match the two lists in order, so one missed dish doesn't make every later one look wrong. */
function pairUp(want: Answer['dishes'], got: Bill['items']): [number, number][] {
  const worth = (i: number, j: number) => {
    const alike = likeness(want[i].name, got[j].name);
    const same = paise(want[i].amount) === got[j].amount;
    return same || alike >= 0.5 ? alike + (same ? 1 : 0) + 0.01 : 0;
  };
  const best = Array.from({ length: want.length + 1 }, () => new Array<number>(got.length + 1).fill(0));
  for (let i = want.length - 1; i >= 0; i--) {
    for (let j = got.length - 1; j >= 0; j--) {
      const w = worth(i, j);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], w > 0 ? w + best[i + 1][j + 1] : 0);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < want.length && j < got.length) {
    const w = worth(i, j);
    if (w > 0 && best[i][j] === w + best[i + 1][j + 1]) pairs.push([i++, j++]);
    else if (best[i][j] === best[i + 1][j]) i++;
    else j++;
  }
  return pairs;
}

/** `rows` is the text the reader saw, line by line. It tells a misread from a mix-up. */
export function compare(want: Answer, got: Bill, rows: string[]): Score {
  const seen = new Set((rows.join('\n').replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/g) ?? []).map((n) => paise(Number(n))));
  const causeOf = (amount: number): Cause => (seen.has(Math.abs(amount)) ? 'sorting' : 'letters');
  const mistakes: Mistake[] = [];
  const note = (cause: Cause, text: string) => mistakes.push({ cause, text });

  const pairs = pairUp(want.dishes, got.items);
  let amounts = 0, names = 0, quantities = 0;
  for (const [i, j] of pairs) {
    const w = want.dishes[i], g = got.items[j];
    if (paise(w.amount) === g.amount) amounts++;
    else note('letters', `${w.name}: ${rs(paise(w.amount))} read as ${rs(g.amount)}`);
    if (plain(w.name) === plain(g.name)) names++;
    else note('letters', `name "${w.name}" read as "${g.name}"`);
    if (w.qty === g.quantity) quantities++;
    else note('sorting', `${w.name}: quantity ${w.qty} read as ${g.quantity}`);
  }
  want.dishes.forEach((w, i) => {
    if (!pairs.some(([k]) => k === i)) note(causeOf(paise(w.amount)), `missed the dish "${w.name}" ${rs(paise(w.amount))}`);
  });
  got.items.forEach((g, j) => {
    if (!pairs.some(([, k]) => k === j)) note('sorting', `"${g.name}" ${rs(g.amount)} is not a dish`);
  });

  const left = got.charges.map((c) => ({ label: c.label, amount: c.amount }));
  let chargesRight = 0;
  for (const c of want.charges) {
    const at = left.findIndex((g) => g.amount === paise(c.amount));
    if (at >= 0) {
      chargesRight++;
      left.splice(at, 1);
    } else note(causeOf(paise(c.amount)), `missed the charge "${c.label}" ${rs(paise(c.amount))}`);
  }
  for (const g of left) note('sorting', `"${g.label}" ${rs(g.amount)} is not a charge on this bill`);

  const total = want.total === null ? null : paise(want.total);
  const totalRead = total !== null && got.printedTotal === total;
  if (total !== null && !totalRead) {
    if (got.printedTotal === undefined) note(causeOf(total), `missed the total ${rs(total)}`);
    else note(seen.has(total) ? 'sorting' : 'letters', `total ${rs(total)} read as ${rs(got.printedTotal)}`);
  }

  const extra = got.items.length - pairs.length;
  // A missed total is fine (the app adds up the lines itself); a wrong one is not.
  const moneyRight =
    amounts === want.dishes.length && extra === 0 && chargesRight === want.charges.length && left.length === 0 &&
    (total === null || got.printedTotal === undefined || totalRead);
  return {
    dishes: want.dishes.length, found: pairs.length, amounts, names, quantities, extra,
    charges: want.charges.length, chargesRight, hasTotal: total !== null, totalRead,
    moneyRight, perfect: mistakes.length === 0, mistakes,
  };
}

/** The reader's own result as a starting point, for a person to correct. */
export function draftAnswer(bill: Bill): Answer {
  return {
    checked: false,
    dishes: bill.items.map((i) => ({ name: i.name, qty: i.quantity, amount: i.amount / 100 })),
    charges: bill.charges.map((c) => ({ label: c.label, amount: c.amount / 100 })),
    total: bill.printedTotal === undefined ? null : bill.printedTotal / 100,
  };
}

/** Problems with a typed-in answer. A wrong answer would make the score wrong. */
export function answerProblems(a: Answer): string[] {
  const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!a || !Array.isArray(a.dishes) || !Array.isArray(a.charges)) return ['"dishes" or "charges" is missing'];
  if (a.dishes.length === 0) return ['no dishes are listed'];
  if (a.dishes.some((d) => !d || typeof d.name !== 'string' || !number(d.qty) || !number(d.amount))) {
    return ['every dish needs a "name" in quotes, and "qty" and "amount" as plain numbers'];
  }
  if (a.charges.some((c) => !c || typeof c.label !== 'string' || !number(c.amount))) {
    return ['every charge needs a "label" in quotes, and "amount" as a plain number'];
  }
  if (a.total !== null && !number(a.total)) return ['"total" must be a plain number, or null if none is printed'];
  if (a.total === null) return [];
  const sum = [...a.dishes, ...a.charges].reduce((s, x) => s + paise(x.amount), 0);
  // Bills round to a whole rupee.
  if (Math.abs(sum - paise(a.total)) < 100) return [];
  return [`dishes and charges add up to ${rs(sum)}, but the total says ${rs(paise(a.total))}`];
}
