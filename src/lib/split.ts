import type {
  Bill,
  BillItem,
  Charge,
  ChargeScope,
  Person,
  PersonLine,
  PersonResult,
  Shares,
  SplitResult,
} from './types';

/**
 * Split `amount` (integer minor units) across `weights` so the parts add up
 * exactly to `amount`. Uses the largest-remainder method; ties go to the
 * earlier key, so results are deterministic.
 */
export function allocate(amount: number, weights: Record<string, number>): Record<string, number> {
  const keys = Object.keys(weights).filter((k) => weights[k] > 0);
  const out: Record<string, number> = {};
  if (keys.length === 0) return out;

  const totalWeight = keys.reduce((s, k) => s + weights[k], 0);
  const sign = amount < 0 ? -1 : 1;
  const abs = Math.abs(amount);

  let assigned = 0;
  const remainders = keys.map((k, index) => {
    const exact = (abs * weights[k]) / totalWeight;
    const floor = Math.floor(exact);
    out[k] = floor;
    assigned += floor;
    return { k, rem: exact - floor, index };
  });

  let left = abs - assigned;
  remainders.sort((a, b) => b.rem - a.rem || a.index - b.index);
  for (let i = 0; left > 0; i = (i + 1) % remainders.length, left--) {
    out[remainders[i].k] += 1;
  }

  for (const k of keys) out[k] *= sign;
  return out;
}

export function itemsSubtotal(bill: Bill): number {
  return bill.items.reduce((s, i) => s + i.amount, 0);
}

export function chargesTotal(bill: Bill): number {
  return bill.charges.reduce((s, c) => s + c.amount, 0);
}

export function billTotal(bill: Bill): number {
  return itemsSubtotal(bill) + chargesTotal(bill);
}

/** What the bill comes to before any offer: the printed total, unless it disagrees with the lines. */
export function totalBeforeOffer(bill: Bill): number {
  const sum = billTotal(bill);
  return bill.printedTotal !== undefined && Math.abs(bill.printedTotal - sum) < 100 ? bill.printedTotal : sum;
}

/** The offer in money: negative for a discount, positive if more was paid (a fee or tip). */
export function offerAmount(bill: Bill): { amount: number; appliesTo: ChargeScope } {
  const { offer } = bill;
  const total = Math.max(0, totalBeforeOffer(bill));
  if (!offer) return { amount: 0, appliesTo: 'all' };
  if (offer.mode === 'paid') {
    // An exact amount paid always wins, even if it's more off than the food came to.
    const amount = offer.value - total;
    const fits = amount < 0 && -amount <= scopeTotal(bill, offer.appliesTo);
    return { amount, appliesTo: fits ? offer.appliesTo : 'all' };
  }
  const most = offer.appliesTo === 'all' ? total : Math.min(total, scopeTotal(bill, offer.appliesTo));
  const off = offer.mode === 'percent' ? Math.round((most * offer.value) / 10000) : offer.value;
  const amount = Math.min(Math.max(off, 0), most);
  return { amount: amount === 0 ? 0 : -amount, appliesTo: offer.appliesTo };
}

/** Items of one kind, with the taxes that are only on them. */
function scopeTotal(bill: Bill, scope: ChargeScope): number {
  const items = bill.items.reduce((s, i) => s + (inScope(i, scope) ? i.amount : 0), 0);
  return Math.max(0, items + bill.charges.reduce((s, c) => s + (c.appliesTo === scope ? c.amount : 0), 0));
}

function inScope(item: BillItem, scope: ChargeScope): boolean {
  if (scope === 'all') return true;
  if (scope === 'alcohol') return item.category === 'alcohol';
  // "food" taxes (e.g. GST on food) cover everything that is not alcohol.
  return item.category !== 'alcohol';
}

/** True if this person's preferences rule out sharing the item. */
export function excludedByPrefs(person: Person, item: BillItem): boolean {
  if (person.noAlcohol && item.category === 'alcohol') return true;
  if (person.vegOnly && item.diet === 'nonveg') return true;
  return false;
}

/**
 * "Everyone shared this": give an equal share of the item to every person
 * whose preferences allow it (non-drinkers skip alcohol, veg-only skips non-veg).
 */
/** Everyone shares every item (minus no-alcohol / veg-only exclusions): the quick office-lunch split. */
export function shareEverythingWithEveryone(items: BillItem[], people: Person[]): Shares {
  return Object.fromEntries(items.map((item) => [item.id, shareWithEveryone(item, people)]));
}

export function shareWithEveryone(item: BillItem, people: Person[]): Record<string, number> {
  const shares: Record<string, number> = {};
  for (const p of people) {
    if (!excludedByPrefs(p, item)) shares[p.id] = 1;
  }
  return shares;
}

/** Checks that what was read from the bill adds up. Returns human-readable problems. */
export function checkBill(bill: Bill): string[] {
  const problems: string[] = [];
  for (const item of bill.items) {
    if (!Number.isInteger(item.amount) || item.amount < 0) {
      problems.push(`"${item.name}" has an invalid amount.`);
    }
  }
  if (bill.printedTotal !== undefined) {
    const diff = billTotal(bill) - bill.printedTotal;
    // Bills often round the grand total to the nearest whole unit (100 minor units).
    if (Math.abs(diff) >= 100) {
      problems.push(
        `Items and charges add up to ${formatMoney(billTotal(bill), bill.currency)}, ` +
          `but the bill says ${formatMoney(bill.printedTotal, bill.currency)}. ` +
          `Check for a missing or misread line.`,
      );
    }
  }
  return problems;
}

/**
 * The main calculation.
 * 1. Each item is split among the people who claimed it, by weight.
 * 2. Each charge (tax, service, discount) is split in proportion to what each
 *    person ordered from the items that charge applies to. So VAT on alcohol is
 *    paid only by the people who shared alcohol.
 * 3. A rounding adjustment (bill total vs printed total) is spread across everyone.
 * 4. An offer used while paying shrinks what everyone owes by the same percentage.
 */
export function computeSplit(bill: Bill, people: Person[], shares: Shares): SplitResult {
  const warnings: string[] = [];
  const results: Record<string, PersonResult> = {};
  for (const p of people) {
    results[p.id] = {
      personId: p.id,
      items: [],
      charges: [],
      itemsSubtotal: 0,
      chargesTotal: 0,
      offer: 0,
      adjustments: [],
      total: 0,
    };
  }
  const peopleById = Object.fromEntries(people.map((p) => [p.id, p]));

  // personId -> scope -> amount of items in that scope they are paying for
  const base: Record<string, Record<ChargeScope, number>> = {};
  for (const p of people) base[p.id] = { all: 0, food: 0, alcohol: 0 };

  // The same for dishes nobody has claimed yet. They hold back their part of the
  // taxes, so whoever picks first doesn't appear to owe all of them.
  const unclaimed: Record<ChargeScope, number> = { all: 0, food: 0, alcohol: 0 };
  const NOBODY = '';

  const unassignedItemIds: string[] = [];

  for (const item of bill.items) {
    const raw = shares[item.id] ?? {};
    const weights: Record<string, number> = {};
    for (const [pid, w] of Object.entries(raw)) {
      if (peopleById[pid] && w > 0) weights[pid] = w;
    }
    if (Object.keys(weights).length === 0) {
      unassignedItemIds.push(item.id);
      for (const scope of ['all', 'food', 'alcohol'] as ChargeScope[]) {
        if (inScope(item, scope)) unclaimed[scope] += item.amount;
      }
      continue;
    }
    for (const pid of Object.keys(weights)) {
      if (excludedByPrefs(peopleById[pid], item)) {
        warnings.push(`${peopleById[pid].name} is marked ${item.category === 'alcohol' ? 'no alcohol' : 'veg only'} but shares "${item.name}".`);
      }
    }
    const parts = allocate(item.amount, weights);
    const sharers = Object.keys(parts).length;
    for (const [pid, amt] of Object.entries(parts)) {
      const r = results[pid];
      r.items.push({ label: sharers > 1 ? `${item.name} (shared ${sharers} ways)` : item.name, amount: amt });
      r.itemsSubtotal += amt;
      for (const scope of ['all', 'food', 'alcohol'] as ChargeScope[]) {
        if (inScope(item, scope)) base[pid][scope] += amt;
      }
    }
  }

  const allocateCharge = (charge: Pick<Charge, 'label' | 'amount' | 'appliesTo'>) => {
    // Nothing claimed yet: charges follow items, so there is nothing to split.
    if (people.every((p) => base[p.id].all === 0)) return;
    const weights: Record<string, number> = {};
    for (const p of people) weights[p.id] = base[p.id][charge.appliesTo];
    weights[NOBODY] = unclaimed[charge.appliesTo];
    if (Object.values(weights).every((w) => w === 0)) {
      // Nobody had items this charge applies to (e.g. a misclassified item):
      // fall back to everything each person ordered.
      for (const p of people) weights[p.id] = base[p.id].all;
      weights[NOBODY] = unclaimed.all;
      if (charge.amount !== 0 && charge.appliesTo !== 'all' && unassignedItemIds.length === 0) {
        warnings.push(`"${charge.label}" applies to ${charge.appliesTo} items, but none are assigned, so it was split across everything.`);
      }
    }
    const parts = allocate(charge.amount, weights);
    for (const [pid, amt] of Object.entries(parts)) {
      if (amt === 0 || pid === NOBODY) continue;
      results[pid].charges.push({ label: charge.label, amount: amt });
      results[pid].chargesTotal += amt;
    }
  };

  for (const charge of bill.charges) allocateCharge(charge);

  if (bill.printedTotal !== undefined && unassignedItemIds.length === 0) {
    const roundOff = bill.printedTotal - billTotal(bill);
    if (roundOff !== 0 && Math.abs(roundOff) < 100) {
      allocateCharge({ label: 'Round off', amount: roundOff, appliesTo: 'all' });
    }
  }

  const before = totalBeforeOffer(bill);
  const offer = offerAmount(bill);
  if (offer.amount !== 0) {
    const soFar = (id: string) => results[id].itemsSubtotal + results[id].chargesTotal;
    const weights = Object.fromEntries(people.map((p) => [p.id, offer.appliesTo === 'all' ? soFar(p.id) : base[p.id][offer.appliesTo]]));
    // Dishes nobody has claimed keep their part of the offer.
    weights[NOBODY] = offer.appliesTo === 'all' ? before - people.reduce((s, p) => s + soFar(p.id), 0) : unclaimed[offer.appliesTo];
    const label = offer.amount > 0 ? 'Extra paid (fee or tip)' : bill.offer?.mode === 'percent' ? `Discount ${bill.offer.value / 100}%` : 'Discount';
    for (const [pid, amt] of Object.entries(allocate(offer.amount, weights))) {
      if (amt === 0 || pid === NOBODY) continue;
      results[pid].charges.push({ label, amount: amt });
      results[pid].chargesTotal += amt;
      results[pid].offer = amt;
    }
  }

  const list = people.map((p) => {
    const r = results[p.id];
    r.total = r.itemsSubtotal + r.chargesTotal;
    return r;
  });

  // Treats: everyone not being treated covers the treated people's shares equally.
  const treated = people.filter((p) => p.treated);
  const covering = people.filter((p) => !p.treated);
  if (treated.length > 0 && covering.length === 0) {
    warnings.push('Everyone is marked as treated, so nobody is left to pay. Untick one person.');
  } else {
    for (const t of treated) {
      const owed = results[t.id].total;
      if (owed === 0) continue;
      const parts = allocate(owed, Object.fromEntries(covering.map((p) => [p.id, 1])));
      for (const [pid, amt] of Object.entries(parts)) {
        results[pid].adjustments.push({ label: `Treating ${t.name}`, amount: amt });
        results[pid].total += amt;
      }
      results[t.id].adjustments.push({ label: "It's on the group", amount: -owed });
      results[t.id].total = 0;
    }
  }

  return {
    people: list,
    unassignedItemIds,
    allocatedTotal: list.reduce((s, r) => s + r.total, 0),
    billTotal: before + offer.amount,
    warnings: Array.from(new Set(warnings)),
  };
}

export function formatMoney(minor: number, currency = 'INR'): string {
  const value = minor / 100;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function toMinor(major: number): number {
  return Math.round(major * 100);
}

export function sumLines(lines: PersonLine[]): number {
  return lines.reduce((s, l) => s + l.amount, 0);
}
