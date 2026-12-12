import { describe, expect, it } from '@jest/globals';
import { SAMPLE_BILL } from './sample-bill';
import { allocate, checkBill, computeSplit, shareWithEveryone } from './split';
import type { Person, Shares } from './types';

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
