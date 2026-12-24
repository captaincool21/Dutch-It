import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, Card, Divider, Field, Row, Screen, SectionHeader, T } from '@/components/kit';
import { niceDate } from '@/components/ledger-ui';
import { formatMoney } from '@/lib/split';
import { useLedger } from '@/state/ledger';

export default function ExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ledger, ready, name, setEntryDeleted, comment } = useLedger();
  const [text, setText] = useState('');
  const e = ledger.entries.find((x) => x.id === id);
  if (!e) return <Screen>{ready ? <Banner tone="info">This expense isn&apos;t on this device.</Banner> : null}</Screen>;
  const group = ledger.groups.find((g) => g.id === e.groupId);
  const money = (v: number) => formatMoney(v, e.currency);
  const send = () => {
    if (!text.trim()) return;
    comment(id, text);
    setText('');
  };
  const line = (left: string, right: string, key: string) => (
    <Row key={key} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
      <T style={{ flexShrink: 1 }}>{left}</T>
      <T>{right}</T>
    </Row>
  );

  return (
    <Screen
      footer={
        <Row style={{ flexWrap: 'nowrap' }}>
          <View style={{ flex: 1 }}>
            <Button title={e.deletedAt ? 'Restore' : 'Delete'} icon={e.deletedAt ? 'restart' : 'trash'} kind="secondary" onPress={() => setEntryDeleted(id, !e.deletedAt)} />
          </View>
          {e.kind === 'expense' && !e.deletedAt ? (
            <View style={{ flex: 1 }}>
              <Button title="Edit" icon="pencil" onPress={() => router.push({ pathname: '/expense/edit', params: { id } })} />
            </View>
          ) : null}
        </Row>
      }>
      {e.deletedAt ? <Banner tone="warn">Deleted. It no longer counts towards anyone&apos;s balance.</Banner> : null}
      <Card style={{ gap: 4 }}>
        <T variant="heading">{e.description}</T>
        <T variant="display">{money(e.amount)}</T>
        <T variant="small" muted>
          {[niceDate(e.date), e.kind === 'payment' ? `Payment${e.method ? ` (${e.method})` : ''}` : e.category, group?.name, e.repeat ? `Repeats ${e.repeat.every}, next ${niceDate(e.repeat.next)}` : '']
            .filter(Boolean)
            .join(' · ')}
        </T>
        {e.original ? (
          <T variant="small" muted>
            {formatMoney(e.original.amount, e.original.currency)} at {e.original.rate}
          </T>
        ) : null}
        {e.note ? <T variant="small">{e.note}</T> : null}
      </Card>
      <Card style={{ gap: 6 }}>
        <T variant="label">Paid by</T>
        {Object.entries(e.paid).map(([p, a]) => line(name(p), money(a), `p${p}`))}
        <Divider />
        <T variant="label">{e.kind === 'payment' ? 'Paid to' : 'Split'}</T>
        {Object.entries(e.owed).map(([p, a]) => line(name(p), money(a), `o${p}`))}
      </Card>
      {e.lines?.length ? (
        <Card style={{ gap: 6 }}>
          <T variant="label">Who had what</T>
          {e.lines.map((l, i) => line(`${name(l.personId)}: ${l.label}`, money(l.amount), `l${i}`))}
        </Card>
      ) : null}
      {e.photo ? <Image source={{ uri: e.photo }} style={{ width: '100%', height: 320, borderRadius: 18 }} contentFit="contain" /> : null}
      <SectionHeader title="Comments" subtitle="Notes to yourself for now: others can't see them until phones can sync." />
      {e.comments.map((c) => (
        <Card key={c.id} style={{ gap: 2 }}>
          <T>{c.text}</T>
          <T variant="small" muted>
            {niceDate(c.at)}
          </T>
        </Card>
      ))}
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field placeholder="Add a comment" value={text} onChangeText={setText} onSubmitEditing={send} submitBehavior="submit" />
        <Button title="Add" small onPress={send} disabled={!text.trim()} />
      </Row>
      <SectionHeader title="History" />
      <Card style={{ gap: 6 }}>
        {[...e.history].reverse().map((h, i) => (
          <T key={i} variant="small" muted>
            {niceDate(h.at)} · {h.text}
          </T>
        ))}
      </Card>
    </Screen>
  );
}
