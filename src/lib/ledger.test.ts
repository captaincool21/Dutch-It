import { describe, expect, it } from '@jest/globals';

import {
  addDueRepeats, checkEntry, describeChange, emptyLedger, friendBalances, groupDebts, ME, mySpending, myTotals, netBalances,
  nextDate, pairDebts, parseBackup, searchEntries, settle, splitAmount, toCsv, type Entry, type Group, type Ledger,
} from './ledger';

let n = 0;
const entry = (paid: Record<string, number>, owed: Record<string, number>, more: Partial<Entry> = {}): Entry => ({
  id: `e${n++}`, kind: 'expense', description: 'Dinner', category: 'Food', currency: 'INR', date: '2026-12-01',
  amount: Object.values(paid).reduce((a, b) => a + b, 0), paid, owed, comments: [], history: [], createdAt: `2026-12-01T00:00:${String(n % 60).padStart(2, '0')}Z`, ...more,
});
const group = (more: Partial<Group> = {}): Group => ({
  id: 'g', name: 'Goa', kind: 'trip', currency: 'INR', memberIds: [ME, 'a', 'b'], simplify: true, createdAt: '', ...more,
});
const ledger = (entries: Entry[], groups: Group[] = []): Ledger => ({
  ...emptyLedger, entries, groups, friends: [{ id: 'a', name: 'Asha' }, { id: 'b', name: 'Bala' }],
});
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('splitAmount', () => {
  const ids = ['x', 'y', 'z'];
  it('splits equally to the last paisa', () => {
    expect(splitAmount(10000, 'equal', ids).owed).toEqual({ x: 3334, y: 3333, z: 3333 });
  });
  it('splits by percent, shares and adjustment, always adding up', () => {
    expect(splitAmount(9999, 'percent', ids, { x: 50, y: 25, z: 25 }).owed).toEqual({ x: 4999, y: 2500, z: 2500 });
    expect(splitAmount(1000, 'shares', ids, { x: 2, y: 1, z: 1 }).owed).toEqual({ x: 500, y: 250, z: 250 });
    expect(splitAmount(1000, 'adjust', ids, { x: 100 }).owed).toEqual({ x: 400, y: 300, z: 300 });
    expect(sum(splitAmount(1001, 'adjust', ids, { x: 100, y: -50 }).owed)).toBe(1001);
  });
  it('explains what is wrong instead of guessing', () => {
    expect(splitAmount(1000, 'exact', ids, { x: 400, y: 500 }).problem).toBe('Left to assign: 1.00');
    expect(splitAmount(1000, 'percent', ids, { x: 50, y: 40 }).problem).toMatch('90%');
    expect(splitAmount(1000, 'shares', ids, {}).problem).toBeTruthy();
    expect(splitAmount(1000, 'adjust', ids, { x: 2000 }).problem).toBeTruthy();
    expect(splitAmount(300, 'adjust', ids, { x: -400 }).problem).toBeTruthy();
    expect(splitAmount(1000, 'equal', []).problem).toBeTruthy();
  });
});

describe('balances', () => {
  it('handles several people paying for one expense', () => {
    const e = entry({ [ME]: 600, a: 300 }, { [ME]: 300, a: 300, b: 300 });
    expect(checkEntry(e)).toBeNull();
    expect(pairDebts([e])).toEqual([{ from: 'b', to: ME, amount: 300, currency: 'INR' }]);
  });
  it('simplifies a chain of debts into one payment', () => {
    const entries = [entry({ a: 500 }, { [ME]: 500 }, { groupId: 'g' }), entry({ [ME]: 500 }, { b: 500 }, { groupId: 'g' })];
    expect(groupDebts(ledger(entries), group())).toEqual([{ from: 'b', to: 'a', amount: 500, currency: 'INR' }]);
    expect(groupDebts(ledger(entries), group({ simplify: false }))).toHaveLength(2);
  });
  it('clears after a payment, ignores deleted entries and keeps currencies apart', () => {
    const e = entry({ [ME]: 1000 }, { [ME]: 500, a: 500 });
    const pay = entry({ a: 500 }, { [ME]: 500 }, { kind: 'payment' });
    const usd = entry({ a: 200 }, { [ME]: 200 }, { currency: 'USD' });
    expect(friendBalances(ledger([e, pay]), 'a')).toEqual([]);
    expect(friendBalances(ledger([e, { ...pay, deletedAt: 'x' }]), 'a')).toEqual([{ groupId: undefined, currency: 'INR', amount: 500 }]);
    expect(myTotals(ledger([e, usd]))).toEqual({ owed: { INR: 500 }, owe: { USD: 200 } });
  });
  it('stays exact over many random expenses', () => {
    let seed = 7;
    const rnd = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
    const ids = [ME, 'a', 'b', 'c', 'd', 'e'];
    const entries: Entry[] = [];
    for (let i = 0; i < 400; i++) {
      const amount = 1 + rnd(99999);
      const paid = splitAmount(amount, 'shares', ids, Object.fromEntries(ids.map((id) => [id, rnd(3)])));
      const owed = splitAmount(amount, 'shares', ids, Object.fromEntries(ids.map((id) => [id, rnd(4)])));
      if (paid.problem || owed.problem) continue;
      const e = entry(paid.owed, owed.owed);
      expect(checkEntry(e)).toBeNull();
      entries.push(e);
    }
    const net = netBalances(entries).INR;
    expect(sum(net)).toBe(0);
    for (const debts of [settle(net, 'INR'), pairDebts(entries)]) {
      const after = { ...net };
      for (const d of debts) {
        after[d.from] += d.amount;
        after[d.to] -= d.amount;
      }
      expect(Object.values(after).every((v) => v === 0)).toBe(true);
    }
    expect(settle(net, 'INR').length).toBeLessThan(ids.length);
  });
});

describe('repeating expenses', () => {
  it('returns to the 31st after a short month', () => {
    expect(nextDate('2027-01-31', 'monthly', 31)).toBe('2027-02-28');
    expect(nextDate('2027-02-28', 'monthly', 31)).toBe('2027-03-31');
    expect(nextDate('2026-12-31', 'weekly', 31)).toBe('2027-01-07');
    expect(nextDate('2028-02-29', 'yearly', 29)).toBe('2029-02-28');
  });
  it('catches up once, and only once', () => {
    let id = 0;
    const rent = entry({ [ME]: 900 }, { a: 900 }, { date: '2026-10-05', repeat: { every: 'monthly', next: '2026-11-05', day: 5 } });
    const once = addDueRepeats(ledger([rent]), '2026-12-24', () => `r${id++}`);
    expect(once.entries.map((e) => e.date)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
    expect(once.entries[0].repeat?.next).toBe('2027-01-05');
    expect(addDueRepeats(once, '2026-12-24', () => 'x')).toBe(once);
  });
});

describe('search, spending, files', () => {
  const l = ledger([
    entry({ [ME]: 1000 }, { [ME]: 400, a: 600 }, { description: 'Beach shack', note: '=1+1', groupId: 'g' }),
    entry({ a: 300 }, { [ME]: 300 }, { category: 'Fuel', date: '2026-11-20' }),
    entry({ a: 600 }, { [ME]: 600 }, { kind: 'payment', description: 'Payment' }),
  ], [group()]);
  it('searches names, groups and amounts', () => {
    expect(searchEntries(l, 'goa beach')).toHaveLength(1);
    expect(searchEntries(l, 'asha')).toHaveLength(3);
    expect(searchEntries(l, '3.00')).toHaveLength(1);
  });
  it('counts my share of spending, not payments', () => {
    expect(mySpending(l.entries, 'INR', 'category')).toEqual([{ key: 'Food', amount: 400 }, { key: 'Fuel', amount: 300 }]);
    expect(mySpending(l.entries, 'INR', 'month').map((m) => m.key)).toEqual(['2026-11', '2026-12']);
  });
  it('writes a CSV that spreadsheets cannot run as a formula', () => {
    const csv = toCsv(l, [entry({ [ME]: 100 }, { a: 100 }, { description: '=HYPERLINK("x")' })]);
    expect(csv.split('\r\n')[1]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv.split('\r\n')[1]).toMatch(/1\.00,1\.00,-1\.00$/);
  });
  it('restores its own backup and refuses a damaged one', () => {
    expect(parseBackup(JSON.stringify(l))).toEqual(l);
    expect(() => parseBackup('{}')).toThrow('backup');
    const bad = structuredClone(l);
    bad.entries[0].owed.a = 1;
    expect(() => parseBackup(JSON.stringify(bad))).toThrow('damaged');
  });
  it('describes an edit in words', () => {
    const [a] = l.entries;
    expect(describeChange(a, { ...a, amount: 2000, date: '2026-12-02' })).toBe('Changed: amount INR 10.00 to INR 20.00, date 2026-12-01 to 2026-12-02');
  });
});
