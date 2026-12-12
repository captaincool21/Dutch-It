import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ACCENT, Banner, Button, Card, Chip, Row, Screen, T } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { computeSplit, excludedByPrefs, formatMoney } from '@/lib/split';
import { useSession } from '@/state/session';

export default function AssignScreen() {
  const { state, dispatch } = useSession();
  const theme = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(state.people[0]?.id ?? null);
  const { bill, people, shares } = state;
  if (!bill || people.length === 0) return <Redirect href="/" />;

  const selected = people.find((p) => p.id === selectedId) ?? people[0];
  const result = computeSplit(bill, people, shares);
  const mine = result.people.find((r) => r.personId === selected.id);
  const unassigned = result.unassignedItemIds.length;

  return (
    <Screen
      footer={
        <View style={{ gap: 8 }}>
          {unassigned > 0 ? (
            <T variant="small" muted style={{ textAlign: 'center' }}>
              {unassigned} item{unassigned === 1 ? '' : 's'} still unclaimed
            </T>
          ) : null}
          <Button title="See who pays what" onPress={() => router.push('/summary')} disabled={unassigned > 0} />
        </View>
      }>
      <T variant="small" muted>Who is picking?</T>
      <Row>
        {people.map((p) => (
          <Chip key={p.id} label={p.name} selected={p.id === selected.id} onPress={() => setSelectedId(p.id)} />
        ))}
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>{selected.name}&apos;s share so far</T>
          <T variant="heading">{formatMoney(mine?.total ?? 0, bill.currency)}</T>
        </Row>
        <T variant="small" muted>Tap everything {selected.name} ate or drank, even if shared.</T>
      </Card>

      {bill.items.map((item) => {
        const itemShares = shares[item.id] ?? {};
        const mineSelected = !!itemShares[selected.id];
        const sharers = people.filter((p) => itemShares[p.id]);
        const excluded = excludedByPrefs(selected, item);
        return (
          <Pressable
            key={item.id}
            onPress={() => dispatch({ type: 'toggleShare', itemId: item.id, personId: selected.id })}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: mineSelected }}>
            <Card
              style={{
                borderWidth: 2,
                borderColor: mineSelected ? ACCENT : 'transparent',
                opacity: excluded && !mineSelected ? 0.5 : 1,
              }}>
              <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                <View style={{ flexShrink: 1 }}>
                  <T style={{ fontWeight: '600' }}>
                    {mineSelected ? '✓ ' : ''}
                    {item.quantity > 1 ? `${item.quantity} × ` : ''}
                    {item.name}
                  </T>
                  <T variant="small" muted>
                    {sharers.length === 0
                      ? 'Nobody yet'
                      : sharers.length === people.length
                        ? 'Everyone'
                        : sharers.map((p) => p.name).join(', ')}
                    {excluded ? `  ·  ${selected.noAlcohol && item.category === 'alcohol' ? 'alcohol' : 'non-veg'}` : ''}
                  </T>
                </View>
                <T style={{ fontWeight: '600' }}>{formatMoney(item.amount, bill.currency)}</T>
              </Row>
              <Pressable
                onPress={() => dispatch({ type: 'shareWithEveryone', itemId: item.id })}
                hitSlop={6}
                style={{ alignSelf: 'flex-start' }}>
                <T variant="small" style={{ color: ACCENT, fontWeight: '600' }}>Shared by everyone</T>
              </Pressable>
            </Card>
          </Pressable>
        );
      })}

      {result.warnings.map((w) => (
        <Banner key={w} tone="warn">{w}</Banner>
      ))}
      <View style={{ height: 1, backgroundColor: theme.backgroundSelected }} />
      <T variant="small" muted>
        &quot;Shared by everyone&quot; skips people marked no alcohol or veg only for those items.
      </T>
    </Screen>
  );
}
