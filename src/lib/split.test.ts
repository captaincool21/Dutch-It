import { describe, expect, it } from '@jest/globals';
import { SAMPLE_BILL } from './sample-bill';
import { allocate, checkBill, computeSplit, shareEverythingWithEveryone, shareWithEveryone } from './split';
import type { Bill, Person, Shares } from './types';

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('allocate', () => {
  it('splits exactly, giving leftover units to the earliest people', () => {
    expect(allocate(100, { a: 1, b: 1, c: 1 })).toEqual({ a: 34, b: 33, c: 33 });
  });

  it('respects weights', () => {
    expect(allocate(300, { a: 2, b: 1 })).toEqual({ a: 200, b: 100 });
  });

  it('handles negative amounts (discounts)', () => {
    const parts = allocate(-100, { a: 1, b: 1, c: 1 });
    expect(sum(parts)).toBe(-100);
    expect(parts.a).toBe(-34);
  });

  it('always adds up for awkward numbers', () => {
    for (const amount of [1, 7, 999, 123457]) {
      expect(sum(allocate(amount, { a: 3, b: 5, c: 7, d: 1 }))).toBe(amount);
    }
  });
});

describe('computeSplit on the sample bill', () => {
  const asha: Person = { id: 'asha', name: 'Asha', noAlcohol: false, vegOnly: false };
  const ben: Person = { id: 'ben', name: 'Ben', noAlcohol: true, vegOnly: true };
  const chitra: Person = { id: 'chitra', name: 'Chitra', noAlcohol: false, vegOnly: false };
  const people = [asha, ben, chitra];

  const shares: Shares = {};
  for (const item of SAMPLE_BILL.items) {
    if (item.category === 'food') shares[item.id] = shareWithEveryone(item, people);
  }
  shares.i5 = { asha: 1, chitra: 1 }; // beer
  shares.i6 = { asha: 1 }; // rum

  const result = computeSplit(SAMPLE_BILL, people, shares);
  const byId = Object.fromEntries(result.people.map((r) => [r.personId, r]));

  it('assigns every item and adds up exactly to the printed total', () => {
    expect(result.unassignedItemIds).toEqual([]);
    expect(result.allocatedTotal).toBe(290600);
    expect(result.billTotal).toBe(290600);
  });

  it('keeps the veg-only non-drinker out of meat and alcohol', () => {
    const labels = byId.ben.items.map((l) => l.label).join(' ');
    expect(labels).not.toMatch(/Butter Chicken|Beer|Rum/);
  });

  it('charges liquor VAT only to people who drank', () => {
    expect(byId.ben.charges.find((c) => c.label.startsWith('VAT'))).toBeUndefined();
    const vat = (id: string) => byId[id].charges.find((c) => c.label.startsWith('VAT'))?.amount ?? 0;
    expect(vat('asha') + vat('chitra')).toBe(22200);
    expect(vat('asha')).toBeGreaterThan(vat('chitra')); // Asha also had the rum
  });

  it('has no warnings when preferences are respected', () => {
    expect(result.warnings).toEqual([]);
  });

  it('warns when a non-drinker is given alcohol', () => {
    const r = computeSplit(SAMPLE_BILL, people, { ...shares, i5: { ben: 1 } });
    expect(r.warnings.some((w) => w.includes('Ben'))).toBe(true);
  });
});

describe('unassigned items and checks', () => {
  const solo: Person = { id: 'p', name: 'P', noAlcohol: false, vegOnly: false };

  it('charges nothing before any item is claimed', () => {
    const r = computeSplit(SAMPLE_BILL, [solo], {});
    expect(r.people[0].total).toBe(0);
  });

  it('reports items nobody claimed', () => {
    const r = computeSplit(SAMPLE_BILL, [solo], { i1: { p: 1 } });
    expect(r.unassignedItemIds).toHaveLength(SAMPLE_BILL.items.length - 1);
  });

  it('flags a bill whose lines do not match the printed total', () => {
    expect(checkBill(SAMPLE_BILL)).toEqual([]);
    const broken = { ...SAMPLE_BILL, items: SAMPLE_BILL.items.slice(1) };
    expect(checkBill(broken)).toHaveLength(1);
  });

  it('one person pays the whole bill', () => {
    const all: Shares = Object.fromEntries(SAMPLE_BILL.items.map((i) => [i.id, { p: 1 }]));
    expect(computeSplit(SAMPLE_BILL, [solo], all).people[0].total).toBe(290600);
  });
});

describe('treats', () => {
  it("moves a treated person's share onto everyone else, equally, and keeps the total", () => {
    const people = [
      { id: 'a', name: 'Asha', noAlcohol: false, vegOnly: false, treated: true },
      { id: 'b', name: 'Bala', noAlcohol: false, vegOnly: false },
      { id: 'c', name: 'Chitra', noAlcohol: false, vegOnly: false },
    ];
    const bill = {
      restaurant: 'Cafe',
      currency: 'INR',
      items: [
        { id: 'x', name: 'Cake', quantity: 1, amount: 30001, category: 'food' as const, diet: 'veg' as const },
        { id: 'y', name: 'Coffee', quantity: 1, amount: 9000, category: 'food' as const, diet: 'veg' as const },
      ],
      charges: [],
    };
    const shares = { x: { a: 1 }, y: { b: 1, c: 1 } };
    const r = computeSplit(bill, people, shares);
    const by = Object.fromEntries(r.people.map((p) => [p.personId, p]));
    expect(by.a.total).toBe(0);
    expect(by.b.total + by.c.total).toBe(39001);
    expect(Math.abs(by.b.total - by.c.total)).toBeLessThanOrEqual(1);
    expect(by.b.adjustments[0].label).toBe('Treating Asha');
    expect(r.allocatedTotal).toBe(r.billTotal);
  });

  it('warns when everyone is treated and changes nothing', () => {
    const people = [{ id: 'a', name: 'Asha', noAlcohol: false, vegOnly: false, treated: true }];
    const bill = {
      restaurant: 'Cafe',
      currency: 'INR',
      items: [{ id: 'x', name: 'Cake', quantity: 1, amount: 100, category: 'food' as const, diet: 'veg' as const }],
      charges: [],
    };
    const r = computeSplit(bill, people, { x: { a: 1 } });
    expect(r.people[0].total).toBe(100);
    expect(r.warnings.join(' ')).toMatch(/Everyone is marked as treated/);
  });
});

describe('shareEverythingWithEveryone', () => {
  it('shares every item, still skipping drinks for non-drinkers', () => {
    const people = [
      { id: 'a', name: 'Asha', noAlcohol: true, vegOnly: false },
      { id: 'b', name: 'Bala', noAlcohol: false, vegOnly: false },
    ];
    const s = shareEverythingWithEveryone(SAMPLE_BILL.items, people);
    expect(Object.keys(s)).toHaveLength(SAMPLE_BILL.items.length);
    expect(s.i5).toEqual({ b: 1 });
    expect(s.i1).toEqual({ a: 1, b: 1 });
  });
});

it('leaves the taxes on unclaimed dishes unclaimed too', () => {
  const people = [{ id: 'a', name: 'A', noAlcohol: false, vegOnly: false }];
  const item = (id: string) => ({ id, name: id, quantity: 1, amount: 10000, category: 'food' as const, diet: 'veg' as const });
  const bill: Bill = {
    restaurant: '', currency: 'INR', items: [item('x'), item('y')],
    charges: [{ id: 'c', label: 'GST', kind: 'tax', amount: 1000, appliesTo: 'all' }],
  };
  expect(computeSplit(bill, people, { x: { a: 1 } }).people[0].total).toBe(10500);
  expect(computeSplit(bill, people, { x: { a: 1 }, y: { a: 1 } }).allocatedTotal).toBe(21000);
});
