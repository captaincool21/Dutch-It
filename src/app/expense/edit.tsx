import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { Banner, Button, Card, Chip, Field, Row, Screen, SectionHeader, T } from '@/components/kit';
import { MoneyInput } from '@/components/money-input';
import { keepPhoto } from '@/lib/files';
import { CATEGORIES, ME, nextDate, splitAmount, today, type Entry, type ExpenseCategory, type Repeat, type SplitMode } from '@/lib/ledger';
import { formatMoney } from '@/lib/split';
import { makeId, useLedger } from '@/state/ledger';

const MODES: { value: SplitMode; label: string }[] = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact amounts' },
  { value: 'percent', label: 'Percent' },
  { value: 'shares', label: 'Shares' },
  { value: 'adjust', label: 'Plus / minus' },
];
const REPEATS: Repeat[] = ['weekly', 'fortnightly', 'monthly', 'yearly'];
const realDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

export default function EditExpenseScreen() {
  const { id, groupId, friendId } = useLocalSearchParams<{ id?: string; groupId?: string; friendId?: string }>();
  const { ledger, ready } = useLedger();
  const entry = ledger.entries.find((e) => e.id === id);
  if (!ready || (id && !entry)) return null;
  return <ExpenseForm key={id ?? 'new'} entry={entry} startGroup={groupId} startFriend={friendId} />;
}

function ExpenseForm({ entry, startGroup, startFriend }: { entry?: Entry; startGroup?: string; startFriend?: string }) {
  const { ledger, name, saveEntry, saveGroup } = useLedger();
  const [groupId, setGroupId] = useState(entry ? entry.groupId : startGroup);
  const group = ledger.groups.find((g) => g.id === groupId);
  const base = group?.currency ?? 'INR';

  const [description, setDescription] = useState(entry?.description ?? '');
  const [amount, setAmount] = useState<number | undefined>(entry?.original?.amount ?? entry?.amount);
  const [currency, setCurrency] = useState(entry?.original?.currency ?? entry?.currency ?? base);
  const [rate, setRate] = useState(entry?.original ? String(entry.original.rate) : '');
  const [category, setCategory] = useState<ExpenseCategory>(entry?.category ?? 'Food');
  const [date, setDate] = useState(entry?.date ?? today());
  const [people, setPeople] = useState<string[]>(
    entry ? Object.keys(entry.owed) : (group?.memberIds ?? [ME, ...(startFriend ? [startFriend] : [])]),
  );
  const [paidBy, setPaidBy] = useState<string[]>(entry ? Object.keys(entry.paid) : [ME]);
  const [paidAmounts, setPaidAmounts] = useState<Record<string, number>>(entry && !entry.original ? entry.paid : {});
  const [mode, setMode] = useState<SplitMode>(entry?.split?.mode ?? (entry ? 'exact' : (group?.defaultSplit?.mode ?? 'equal')));
  const [values, setValues] = useState<Record<string, number>>(entry?.split?.values ?? (entry ? entry.owed : (group?.defaultSplit?.values ?? {})));
  const [repeat, setRepeat] = useState<Repeat | null>(entry?.repeat?.every ?? null);
  const [note, setNote] = useState(entry?.note ?? '');
  const [photo, setPhoto] = useState(entry?.photo);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pool = group ? group.memberIds : [ME, ...ledger.friends.map((f) => f.id)];
  const code = currency.trim().toUpperCase();
  const convert = !!group && code !== base;
  const rateNumber = Number(rate.replace(',', '.'));
  const finalCurrency = convert ? base : code;
  // Splits and balances are worked out in the group's currency.
  const cost = amount === undefined ? 0 : convert ? (rateNumber > 0 ? Math.round(amount * rateNumber) : 0) : amount;

  const split = splitAmount(cost, mode, people, values);
  const paidLeft = cost - paidBy.reduce((s, p) => s + (paidAmounts[p] ?? 0), 0);

  const toggle = (list: string[], pid: string) => (list.includes(pid) ? list.filter((x) => x !== pid) : [...list, pid]);
  const chooseGroup = (gid?: string) => {
    const next = ledger.groups.find((g) => g.id === gid);
    setGroupId(gid);
    setPeople(next ? next.memberIds : [ME]);
    setPaidBy([ME]);
    setCurrency(next?.currency ?? 'INR');
    setMode(next?.defaultSplit?.mode ?? 'equal');
    setValues(next?.defaultSplit?.values ?? {});
  };

  const addPhoto = async () => {
    setError(null);
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
      if (!r.canceled && r.assets?.length) setPhoto(await keepPhoto(r.assets[0].uri, makeId('r')));
    } catch {
      setError('That photo could not be added.');
    }
  };

  const save = () => {
    setError(null);
    if (!description.trim()) return setError('Say what it was for.');
    if (!/^[A-Z]{3}$/.test(code)) return setError('Use a three-letter currency code, like INR or USD.');
    if (convert && !(rateNumber > 0)) return setError(`Enter how many ${base} one ${code} is worth.`);
    if (cost <= 0) return setError('Enter an amount.');
    if (!realDate(date)) return setError('Write the date as year-month-day, like 2026-12-24.');
    if (split.problem) return setError(split.problem);
    if (paidBy.length === 0) return setError('Choose who paid.');
    const everyone = new Set([...people, ...paidBy]);
    if (everyone.size < 2) return setError('Add someone to split this with.');
    const paid = paidBy.length === 1 ? { [paidBy[0]]: cost } : Object.fromEntries(paidBy.filter((p) => paidAmounts[p]).map((p) => [p, paidAmounts[p]]));
    const day = Number(date.slice(8, 10));
    try {
      saveEntry(
        {
          kind: 'expense',
          groupId,
          description: description.trim(),
          category,
          amount: cost,
          currency: finalCurrency,
          original: convert && amount ? { currency: code, amount, rate: rateNumber } : undefined,
          date,
          paid,
          owed: split.owed,
          split: { mode, values },
          note: note.trim() || undefined,
          photo,
          // Dishes describe the old amounts, so drop them once the amount changes.
          lines: entry && entry.amount === cost && JSON.stringify(entry.owed) === JSON.stringify(split.owed) ? entry.lines : undefined,
          repeat: repeat
            ? entry?.repeat?.every === repeat && entry.date === date
              ? entry.repeat
              : { every: repeat, next: nextDate(date, repeat, day), day }
            : undefined,
        },
        entry?.id,
      );
    } catch (e) {
      return setError(e instanceof Error ? e.message : String(e));
    }
    if (group && remember) saveGroup({ ...group, defaultSplit: { mode, values } });
    router.back();
  };

  return (
    <Screen footer={<Button title="Save" icon="check" onPress={save} />}>
      <Stack.Screen options={{ title: entry ? 'Edit expense' : 'Add expense' }} />
      {!entry && !startGroup && !startFriend && ledger.groups.some((g) => !g.deletedAt) ? (
        <Row>
          <Chip label="No group" selected={!groupId} onPress={() => chooseGroup(undefined)} />
          {ledger.groups.filter((g) => !g.deletedAt).map((g) => (
            <Chip key={g.id} label={g.name} selected={groupId === g.id} onPress={() => chooseGroup(g.id)} />
          ))}
        </Row>
      ) : null}
      <Card>
        <Field label="What was it for?" placeholder="Dinner, petrol, Wi-Fi" value={description} onChangeText={setDescription} />
        <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <MoneyInput label="Amount" value={amount} onChange={setAmount} />
          </View>
          <View style={{ width: 84 }}>
            <Field label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="characters" maxLength={3} />
          </View>
        </Row>
        {convert ? (
          <>
            <Field label={`1 ${code || '…'} in ${base}`} placeholder="e.g. 84.50" value={rate} onChangeText={setRate} keyboardType="decimal-pad" inputMode="decimal" />
            {cost > 0 ? <T variant="small" muted>{formatMoney(cost, base)}</T> : null}
          </>
        ) : null}
        <Field label="Date" value={date} onChangeText={setDate} placeholder="2026-12-24" />
      </Card>
      <Row>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </Row>

      <SectionHeader title="Who paid?" subtitle="Pick more than one if several people chipped in." />
      <Row>
        {pool.map((p) => (
          <Chip key={p} label={name(p)} selected={paidBy.includes(p)} onPress={() => setPaidBy((l) => toggle(l, p))} />
        ))}
      </Row>
      {paidBy.length > 1 ? (
        <Card>
          {paidBy.map((p) => (
            <MoneyInput key={p} label={`${name(p)} paid`} value={paidAmounts[p]} onChange={(v) => setPaidAmounts((m) => ({ ...m, [p]: v ?? 0 }))} />
          ))}
          <T variant="small" muted>
            {paidLeft === 0 ? 'Adds up.' : `${formatMoney(Math.abs(paidLeft), finalCurrency.length === 3 ? finalCurrency : 'INR')} ${paidLeft > 0 ? 'still to enter' : 'too much'}`}
          </T>
        </Card>
      ) : null}

      <SectionHeader title="Who shares it?" subtitle="Leave yourself out if someone owes you the whole amount." />
      <Row>
        {pool.map((p) => (
          <Chip key={p} label={name(p)} selected={people.includes(p)} onPress={() => setPeople((l) => toggle(l, p))} />
        ))}
      </Row>
      {!group && ledger.friends.length === 0 ? <Banner tone="info">Add a friend from the Friends tab first.</Banner> : null}
      <Row>
        {MODES.map((m) => (
          <Chip
            key={m.value}
            label={m.label}
            selected={mode === m.value}
            onPress={() => {
              if (m.value === mode) return;
              setMode(m.value);
              setValues(m.value === 'shares' ? Object.fromEntries(people.map((p) => [p, 1])) : {});
            }}
          />
        ))}
      </Row>
      <Card>
        {people.map((p) =>
          mode === 'equal' ? null : mode === 'exact' || mode === 'adjust' ? (
            <MoneyInput
              key={`${mode}${p}`}
              label={mode === 'adjust' ? `${name(p)} pays extra (or less)` : name(p)}
              allowNegative={mode === 'adjust'}
              value={values[p]}
              onChange={(v) => setValues((m) => ({ ...m, [p]: v ?? 0 }))}
            />
          ) : (
            <NumberField
              key={`${mode}${p}`}
              label={`${name(p)} (${mode === 'percent' ? '%' : 'shares'})`}
              value={values[p]}
              onChange={(v) => setValues((m) => ({ ...m, [p]: v }))}
            />
          ),
        )}
        {split.problem ? (
          <T variant="small" muted>{split.problem}</T>
        ) : cost > 0 ? (
          people.map((p) => (
            <Row key={p} style={{ justifyContent: 'space-between' }}>
              <T variant="small">{name(p)}</T>
              <T variant="small">{formatMoney(split.owed[p] ?? 0, finalCurrency.length === 3 ? finalCurrency : 'INR')}</T>
            </Row>
          ))
        ) : (
          <T variant="small" muted>Enter the amount to see each share.</T>
        )}
        {group && mode !== 'exact' && mode !== 'adjust' ? (
          <Row>
            <Chip label="Remember this split for the group" selected={remember} onPress={() => setRemember((r) => !r)} />
          </Row>
        ) : null}
      </Card>

      <SectionHeader title="Repeat" subtitle="Rent, Wi-Fi, maid: added by itself when the date comes and you open the app." />
      <Row>
        <Chip label="Never" selected={!repeat} onPress={() => setRepeat(null)} />
        {REPEATS.map((r) => (
          <Chip key={r} label={r[0].toUpperCase() + r.slice(1)} selected={repeat === r} onPress={() => setRepeat(r)} />
        ))}
      </Row>
      <Field label="Note" value={note} onChangeText={setNote} multiline />
      {Platform.OS === 'web' ? null : <Button title={photo ? 'Change receipt photo' : 'Attach receipt photo'} icon="photo" kind="secondary" onPress={addPhoto} />}
      {error ? <Banner tone="warn">{error}</Banner> : null}
    </Screen>
  );
}

function NumberField({ label, value, onChange }: { label: string; value?: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return (
    <Field
      label={label}
      value={text}
      keyboardType="decimal-pad"
      inputMode="decimal"
      onChangeText={(t) => {
        setText(t);
        const n = Number(t.replace(',', '.'));
        onChange(Number.isFinite(n) ? n : 0);
      }}
    />
  );
}
