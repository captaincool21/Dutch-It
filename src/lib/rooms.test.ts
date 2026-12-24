import { describe, expect, it } from '@jest/globals';

import { cleanCore, reduceCore, type BillCore, type CoreAction } from './bill-core';
import { cleanName, nameKey, sameName, similarName } from './names';
import { memoryStore } from './room-store';
import { changeRoom, createRoom, freeSeat, joinRoom, readCode, viewOf, type RoomError } from './rooms';
import { computeSplit } from './split';

const core = (): BillCore => ({
  bill: {
    restaurant: 'Oye Kake', currency: 'INR', charges: [],
    items: ['i1', 'i2', 'i3'].map((id) => ({ id, name: id, quantity: 1, amount: 30000, category: 'food', diet: 'veg' })),
  },
  people: [{ id: 'h', name: 'Harsh', noAlcohol: false, vegOnly: false }, { id: 'a', name: 'Asha', noAlcohol: false, vegOnly: false }],
  shares: {}, paidBack: {},
});
const open = async () => {
  const store = memoryStore();
  const { code } = await createRoom(store, 'HOST', { core: core(), personId: 'h' });
  let n = 0;
  return {
    store, code,
    join: (device: string, who: object) => joinRoom(store, code, device, { newId: `new${n++}`, ...who }),
    change: (device: string, ...actions: CoreAction[]) => changeRoom(store, code, device, actions),
  };
};
const problem = (p: Promise<unknown>) => p.then(() => 'none', (e: RoomError) => e.problem);

describe('nobody joins twice', () => {
  it('gives the same phone the same place, however often it joins', async () => {
    const { join } = await open();
    const first = await join('P1', { name: 'Bala' });
    const again = await join('P1', { name: 'Bala Kumar' });
    const other = await join('P1', { personId: 'a' });
    expect(again.version).toBe(first.version);
    expect(other.core.people.map((p) => p.name)).toEqual(['Harsh', 'Asha', 'Bala']);
  });
  it('gives the host one place too', async () => {
    const { join } = await open();
    expect((await join('HOST', { name: 'Someone new' })).core.people).toHaveLength(2);
  });
  it('gives one place to one phone when many tap it at the same moment', async () => {
    const { join, store, code } = await open();
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => problem(join(`P${i}`, { personId: 'a' }))));
    expect(results.filter((r) => r === 'none')).toHaveLength(1);
    expect(results.filter((r) => r === 'taken')).toHaveLength(7);
    expect(Object.keys((await store.get(code))!.seats).sort()).toEqual(['a', 'h']);
  });
  it('adds a name once when two phones type it at the same moment', async () => {
    const { join } = await open();
    const results = await Promise.all([problem(join('P1', { name: 'Bala' })), problem(join('P2', { name: ' bala. ' }))]);
    expect(results.sort()).toEqual(['none', 'same-name']);
  });
  it('asks about a similar name, and accepts the answer', async () => {
    const { join } = await open();
    expect(await problem(join('P1', { name: 'ASHA' }))).toBe('same-name');
    expect(await problem(join('P1', { name: 'Asha Sharma' }))).toBe('similar-name');
    expect((await join('P1', { name: 'Asha Sharma', notSame: true })).core.people).toHaveLength(3);
    expect(await problem(join('P2', { name: 'You' }))).toBe('bad');
  });
  it('lets a person move to a new phone once the host frees the place', async () => {
    const { join, store, code } = await open();
    await join('OLD', { personId: 'a' });
    expect(await problem(freeSeat(store, code, 'STRANGER', 'a'))).toBe('forbidden');
    await freeSeat(store, code, 'HOST', 'a');
    const moved = await join('NEW', { personId: 'a' });
    expect(moved.seats.a).toBe('NEW');
    expect(viewOf(moved, 'OLD').core).toBeUndefined();
  });
});

describe('changing a shared bill', () => {
  it('keeps every tap when everyone picks at once', async () => {
    const { join, change, store, code } = await open();
    const phones = ['P1', 'P2', 'P3', 'P4', 'P5'];
    for (const p of phones) await join(p, { name: `Friend ${p}`, notSame: true });
    const seats = (await store.get(code))!.seats;
    const idOf = (d: string) => Object.keys(seats).find((k) => seats[k] === d)!;
    await Promise.all(phones.flatMap((p) => ['i1', 'i2', 'i3'].map((itemId) => change(p, { type: 'setShare', itemId, personId: idOf(p), on: true }))));
    const { shares } = (await store.get(code))!.core;
    for (const i of ['i1', 'i2', 'i3']) expect(Object.keys(shares[i])).toHaveLength(5);
  });
  it('lets guests change only their own things', async () => {
    const { join, change } = await open();
    await join('P1', { personId: 'a' });
    const after = await change('P1',
      { type: 'setShare', itemId: 'i1', personId: 'h', on: true },
      { type: 'updateItem', id: 'i1', patch: { amount: 1 } },
      { type: 'updatePerson', id: 'a', patch: { treated: true } },
      { type: 'setPayer', personId: 'h' },
      { type: 'removePerson', id: 'h' },
      { type: 'setPaidBack', personId: 'h', amount: 500 },
      { type: 'setShare', itemId: 'i1', personId: 'a', on: true });
    expect(after.core).toEqual({ ...core(), shares: { i1: { a: 1 }, i2: {}, i3: {} } });
    expect(await problem(change('STRANGER', { type: 'shareEverything' }))).toBe('forbidden');
  });
  it('gives the same result when a change arrives twice', async () => {
    const { change } = await open();
    const ops: CoreAction[] = [
      { type: 'addPerson', id: 'n1', name: 'Neha' }, { type: 'addItem', id: 'x1' },
      { type: 'shareEverything' }, { type: 'setPayer', personId: 'h' }, { type: 'setPaidBack', personId: 'n1', amount: 500 },
    ];
    const once = await change('HOST', ...ops);
    expect((await change('HOST', ...ops)).core).toEqual(once.core);
  });
  it('shows strangers names only, and never phone fingerprints', async () => {
    const { store, code } = await open();
    const view = viewOf((await store.get(code))!, 'STRANGER');
    expect(view.core).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain('HOST');
    expect(view.people).toEqual([{ id: 'h', name: 'Harsh', taken: true }, { id: 'a', name: 'Asha', taken: false }]);
  });
  it('drops a removed person everywhere, and the split still adds up', async () => {
    const { join, change } = await open();
    await join('P1', { personId: 'a' });
    await change('HOST', { type: 'shareEverything' }, { type: 'setPayer', personId: 'a' });
    const after = await change('HOST', { type: 'removePerson', id: 'a' });
    expect(after.seats).toEqual({ h: 'HOST' });
    expect(after.core.payerId).toBeUndefined();
    const split = computeSplit(after.core.bill, after.core.people, after.core.shares);
    expect(split.allocatedTotal).toBe(split.billTotal);
  });
});

it('rebuilds untrusted bills safely', () => {
  expect(cleanCore(null)).toBeNull();
  expect(cleanCore({ bill: 5 })).toBeNull();
  const bad = JSON.parse('{"bill":{"restaurant":1,"currency":"x","items":[{"id":"__proto__","amount":5},{"id":"ok","amount":1.5,"category":"zzz"},{"id":"ok"}]},"people":[{"id":"p","name":""}],"shares":{"ok":{"p":-1,"q":1}},"payerId":"q"}');
  expect(cleanCore(bad)).toEqual({
    bill: { restaurant: '', currency: 'INR', charges: [], items: [{ id: 'ok', name: '', quantity: 1, amount: 0, category: 'food', diet: 'unknown' }] },
    people: [{ id: 'p', name: 'Someone', noAlcohol: false, vegOnly: false }], shares: { ok: {} }, paidBack: {},
  });
  expect(reduceCore(core(), { type: 'addPerson', id: 'z', name: 'asha' }).people).toHaveLength(2);
});

it('compares names and reads codes', () => {
  expect(nameKey('  ÁSHA   K. ')).toBe('ásha k');
  expect(sameName([{ name: 'आशा' }], 'आशा ')).toBeTruthy();
  expect(sameName([{ name: 'आशा' }], 'आश')).toBeUndefined();
  expect(similarName([{ name: 'Asha Sharma' }], 'Asha Rao')).toBeUndefined();
  expect(cleanName(' me ')).toBe('');
  expect(readCode(' abc-234 ')).toBe('ABC234');
  expect(readCode('Join: https://x.expo.app/join/abc234?x=1')).toBe('ABC234');
  expect(readCode('https://x.expo.app/')).toBeNull();
});

describe('a discount on a shared bill', () => {
  const offer = { mode: 'off', value: 9000, appliesTo: 'all' } as const;
  it('reaches everyone, and only the host can change it', async () => {
    const { change, join } = await open();
    await join('P1', { personId: 'a' });
    expect((await change('HOST', { type: 'updateBill', patch: { offer } })).core.bill.offer).toEqual(offer);
    const tried = await change('P1', { type: 'updateBill', patch: { offer: null } }).catch(() => null);
    expect(tried === null || !!tried.core.bill.offer).toBe(true);
    expect((await change('HOST', { type: 'updateBill', patch: { offer: null } })).core.bill.offer).toBeUndefined();
  });
  it('ignores nonsense values', () => {
    const make = (o: unknown) => cleanCore({ ...core(), bill: { ...core().bill, offer: o } })?.bill.offer;
    expect(make({ mode: 'percent', value: 99999, appliesTo: 'x' })).toEqual({ mode: 'percent', value: 10000, appliesTo: 'all' });
    expect(make({ mode: 'off', value: -5 })).toBeUndefined();
    expect(make('free')).toBeUndefined();
  });
});
