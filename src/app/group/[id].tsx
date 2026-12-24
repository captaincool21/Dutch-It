import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar, Banner, Button, Card, IconButton, ListRow, Row, Screen, Segmented, T } from '@/components/kit';
import { Balance, EntryList } from '@/components/ledger-ui';
import { shareFile } from '@/lib/files';
import { groupDebts, ME, netBalances, newestFirst, toCsv } from '@/lib/ledger';
import { formatMoney } from '@/lib/split';
import { useLedger } from '@/state/ledger';

type View_ = 'expenses' | 'balances' | 'totals';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ledger, ready, name } = useLedger();
  const [view, setView] = useState<View_>('expenses');
  const [error, setError] = useState<string | null>(null);
  const group = ledger.groups.find((g) => g.id === id);
  if (!group) {
    return <Screen>{ready ? <Banner tone="info">This group isn&apos;t on this device.</Banner> : null}</Screen>;
  }
  const entries = ledger.entries.filter((e) => e.groupId === id && !e.deletedAt).sort(newestFirst);
  const net = Object.entries(netBalances(entries));
  const debts = groupDebts(ledger, group);
  const expenses = entries.filter((e) => e.kind === 'expense');
  const currencies = [...new Set(expenses.map((e) => e.currency))];
  const index = (pid: string) => group.memberIds.indexOf(pid);

  return (
    <Screen
      footer={
        <Row style={{ flexWrap: 'nowrap' }}>
          <View style={{ flex: 1 }}>
            <Button
              title="Settle up"
              icon="wallet"
              kind="secondary"
              disabled={debts.length === 0}
              onPress={() => {
                const mine = debts.find((d) => d.from === ME) ?? debts.find((d) => d.to === ME);
                if (mine) router.push({ pathname: '/settle', params: { from: mine.from, to: mine.to, currency: mine.currency, groupId: id } });
                else setView('balances');
              }}
            />
          </View>
          <View style={{ flex: 1.3 }}>
            <Button title="Add expense" icon="plus" onPress={() => router.push({ pathname: '/expense/edit', params: { groupId: id } })} />
          </View>
        </Row>
      }>
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () => (
            <IconButton icon="pencil" label="Edit group" onPress={() => router.push({ pathname: '/group/edit', params: { id } })} />
          ),
        }}
      />
      <Segmented
        options={[
          { value: 'expenses', label: 'Expenses' },
          { value: 'balances', label: 'Balances' },
          { value: 'totals', label: 'Totals' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'expenses' ? <EntryList entries={entries} /> : null}
      {view === 'balances' ? (
        <>
          {debts.length === 0 ? <Banner tone="ok">Everyone is settled up.</Banner> : null}
          {debts.length ? (
            <Card style={{ paddingVertical: 4, gap: 0 }}>
              {debts.map((d) => (
                <ListRow
                  key={d.from + d.to + d.currency}
                  leading={<Avatar name={d.from === ME ? ledger.me.name : name(d.from)} index={index(d.from)} />}
                  title={`${name(d.from)} ${d.from === ME ? 'pay' : 'pays'} ${d.to === ME ? 'you' : name(d.to)}`}
                  subtitle="Tap to settle"
                  right={<T style={{ fontWeight: '700' }}>{formatMoney(d.amount, d.currency)}</T>}
                  onPress={() => router.push({ pathname: '/settle', params: { from: d.from, to: d.to, currency: d.currency, groupId: id } })}
                />
              ))}
            </Card>
          ) : null}
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {group.memberIds.map((m, i) => (
              <ListRow
                key={m}
                leading={<Avatar name={m === ME ? ledger.me.name : name(m)} index={i} />}
                title={name(m)}
                right={
                  <View>
                    {net.filter(([, n]) => n[m]).map(([c, n]) => <Balance key={c} amount={n[m]} currency={c} you={m === ME} />)}
                    {net.every(([, n]) => !n[m]) ? <Balance amount={0} currency={group.currency} /> : null}
                  </View>
                }
              />
            ))}
          </Card>
        </>
      ) : null}
      {view === 'totals' ? (
        <>
          {currencies.length === 0 ? <Card><T muted>No spending yet.</T></Card> : null}
          {currencies.map((c) => {
            const list = expenses.filter((e) => e.currency === c);
            const sum = (pick: (e: (typeof list)[number]) => number) => list.reduce((s, e) => s + pick(e), 0);
            return (
              <Card key={c} style={{ gap: 0 }}>
                <T variant="label">Group spent</T>
                <T variant="title">{formatMoney(sum((e) => e.amount), c)}</T>
                {group.memberIds.map((m, i) => (
                  <ListRow
                    key={m}
                    leading={<Avatar name={m === ME ? ledger.me.name : name(m)} index={i} />}
                    title={name(m)}
                    subtitle={`Paid ${formatMoney(sum((e) => e.paid[m] ?? 0), c)}`}
                    right={<T variant="small">Share {formatMoney(sum((e) => e.owed[m] ?? 0), c)}</T>}
                  />
                ))}
              </Card>
            );
          })}
          <Button
            title="Export this group"
            icon="download"
            kind="secondary"
            onPress={() =>
              shareFile(`${group.name.replace(/[^\w-]+/g, '-')}.csv`, `\uFEFF${toCsv(ledger, entries)}`, 'text/csv').catch(() =>
                setError('The file could not be shared.'),
              )
            }
          />
          {error ? <Banner tone="warn">{error}</Banner> : null}
        </>
      ) : null}
    </Screen>
  );
}
