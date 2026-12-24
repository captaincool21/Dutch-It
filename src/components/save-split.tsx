import { useEffect, useRef, useState } from 'react';

import { Banner, Button, Card, Chip, Row, T } from '@/components/kit';
import { ME, today } from '@/lib/ledger';
import { nameKey } from '@/lib/names';
import type { SplitResult } from '@/lib/types';
import { useLedger } from '@/state/ledger';
import { useSession } from '@/state/session';

/**
 * Once a bill is in the balances, copies its payments there too: one entry per
 * person, whichever phone it was marked on, corrected if the amount changes.
 */
export function RecordPayments() {
  const { state, dispatch } = useSession();
  const { ready, saveEntry, setEntryDeleted } = useLedger();
  const done = useRef(new Set<string>());
  const { savedAs, ledgerIds, payerId, paidBack, recorded, methods, bill, groupId, people } = state;

  useEffect(() => {
    if (!ready || !savedAs || !ledgerIds || !bill) return;
    for (const p of people) {
      const amount = p.id === payerId ? 0 : (paidBack[p.id] ?? 0);
      const old = recorded?.[p.id];
      const from = ledgerIds[p.id];
      const to = payerId ? ledgerIds[payerId] : undefined;
      if (amount === (old?.amount ?? 0) || (amount > 0 && (!from || !to))) continue;
      const key = `${savedAs}:${p.id}:${old?.amount ?? 0}:${amount}`;
      if (done.current.has(key)) continue;
      done.current.clear();
      done.current.add(key);
      if (amount === 0) {
        if (old) setEntryDeleted(old.entryId, true);
        dispatch({ type: 'recorded', personId: p.id, entryId: old?.entryId ?? '', amount: 0 });
        return;
      }
      const entryId = saveEntry(
        {
          kind: 'payment', groupId, description: `Paid back for ${bill.restaurant.trim() || 'the bill'}`, category: 'Other',
          amount, currency: bill.currency, date: today(), paid: { [from]: amount }, owed: { [to!]: amount }, method: methods?.[p.id],
        },
        old?.entryId || undefined,
      );
      if (old?.entryId && old.amount === 0) setEntryDeleted(old.entryId, false);
      dispatch({ type: 'recorded', personId: p.id, entryId, amount });
      return; // The next one follows when this is noted, so nothing is added twice.
    }
  }, [ready, savedAs, ledgerIds, payerId, paidBack, recorded, methods, bill, groupId, people, saveEntry, setEntryDeleted, dispatch]);

  return null;
}

/** Turns this bill into a saved expense, so it counts towards running balances. */
export function SaveSplit({ result }: { result: SplitResult }) {
  const { state, dispatch } = useSession();
  const { ledger, addFriend, saveEntry, saveGroup } = useLedger();
  const { bill, people, payerId, groupId, room } = state;
  const group = ledger.groups.find((g) => g.id === groupId);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!bill || !payerId) return null;
  const savedMe = Object.entries(state.ledgerIds ?? {}).find(([, id]) => id === ME)?.[0];
  const me = room?.me ?? savedMe ?? (people.some((p) => p.id === ME) ? ME : picked);
  const ready = result.unassignedItemIds.length === 0 && result.allocatedTotal === result.billTotal;

  const save = () => {
    setError(null);
    // Work out who each person is in the saved balances: the same friend is never added twice.
    const ids: Record<string, string> = {};
    const taken = new Set<string>();
    const settle = (personId: string, id: string) => {
      ids[personId] = id;
      taken.add(id);
    };
    for (const p of people) {
      const before = state.ledgerIds?.[p.id];
      if (p.id === me) settle(p.id, ME);
      else if (before && before !== ME) settle(p.id, before);
      else if (group && ledger.friends.some((f) => f.id === p.id)) settle(p.id, p.id);
    }
    for (const p of people) {
      if (ids[p.id]) continue;
      const known = ledger.friends.find((f) => !taken.has(f.id) && nameKey(f.name) === nameKey(p.name));
      settle(p.id, known?.id ?? addFriend({ name: p.name, noAlcohol: p.noAlcohol, vegOnly: p.vegOnly }));
    }
    const owed = Object.fromEntries(result.people.filter((r) => r.total > 0).map((r) => [ids[r.personId], r.total]));
    try {
      const entryId = saveEntry(
        {
          kind: 'expense',
          groupId: group?.id,
          description: bill.restaurant.trim() || 'Restaurant bill',
          category: 'Food',
          amount: result.billTotal,
          currency: bill.currency,
          date: today(),
          paid: { [ids[payerId]]: result.billTotal },
          owed,
          lines: result.people.flatMap((r) =>
            [...r.items, ...r.charges, ...r.adjustments].map((l) => ({ personId: ids[r.personId], label: l.label, amount: l.amount })),
          ),
        },
        state.savedAs,
      );
      const guests = group ? Object.values(ids).filter((id) => !group.memberIds.includes(id)) : [];
      if (group && guests.length) saveGroup({ ...group, memberIds: [...group.memberIds, ...guests] });
      dispatch({ type: 'saved', entryId, ledgerIds: ids });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Card>
      <T variant="heading">{group ? `Add to ${group.name}` : 'Keep track of it'}</T>
      <T variant="small" muted>
        {group
          ? 'Updates the running balance for everyone in the group.'
          : me
            ? 'Save it to your balances, so you can see who still owes what.'
            : 'Save it to your balances and settle up later. Which one is you?'}
      </T>
      {me && me !== picked ? null : (
        <Row>
          {people.map((p) => (
            <Chip key={p.id} label={p.name} selected={me === p.id} onPress={() => setPicked(p.id)} />
          ))}
        </Row>
      )}
      {state.savedAs ? <Banner tone="ok">Saved. Find it under Activity{group ? ' and in the group' : ''}.</Banner> : null}
      <Button title={state.savedAs ? 'Save changes' : 'Save'} icon="check" kind="secondary" small onPress={save} disabled={!ready || (!group && !me)} />
      {error ? <Banner tone="warn">{error}</Banner> : null}
    </Card>
  );
}
