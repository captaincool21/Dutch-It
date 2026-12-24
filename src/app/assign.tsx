import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';

import {
  Appear,
  Avatar,
  AvatarStack,
  Banner,
  Button,
  Card,
  DietMark,
  Divider,
  Icon,
  Money,
  PressableScale,
  Row,
  Screen,
  T,
  Tag,
} from '@/components/kit';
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
  const totalOf = (id: string) => result.people.find((r) => r.personId === id)?.total ?? 0;
  const unassigned = result.unassignedItemIds.length;
  const money = (v: number) => formatMoney(v, bill.currency);

  return (
    <Screen
      step={3}
      footer={
        <View style={{ gap: 8 }}>
          {unassigned > 0 ? (
            <T variant="small" muted style={{ textAlign: 'center' }}>
              {unassigned} item{unassigned === 1 ? '' : 's'} still unclaimed
            </T>
          ) : null}
          <Button
            title="See who pays what"
            icon="arrow"
            onPress={() => router.push('/summary')}
            disabled={unassigned > 0}
          />
        </View>
      }>
      <T variant="label">Who is picking?</T>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 14, paddingVertical: 2 }}>
        {people.map((p, index) => {
          const on = p.id === selected.id;
          return (
            <PressableScale
              key={p.id}
              scaleTo={0.92}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setSelectedId(p.id)}
              style={{ alignItems: 'center', gap: 4, width: 76, opacity: on ? 1 : 0.7 }}>
              <Avatar name={p.name} index={index} size={48} ring={on} />
              <T variant="small" numberOfLines={1} style={{ fontWeight: on ? '700' : '500' }}>
                {p.name}
              </T>
              <Money value={totalOf(p.id)} currency={bill.currency} variant="small" muted style={{ fontSize: 11 }} />
            </PressableScale>
          );
        })}
      </ScrollView>

      <Card style={{ backgroundColor: theme.accentSoft, borderColor: theme.accentSoft }}>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <View style={{ flexShrink: 1 }}>
            <T style={{ fontWeight: '700' }}>{selected.name === 'You' ? 'Your' : `${selected.name}'s`} share so far</T>
            <T variant="small" muted>
              Tap everything {selected.name === 'You' ? 'you' : selected.name} had, even if shared.
            </T>
          </View>
          <Money
            value={totalOf(selected.id)}
            currency={bill.currency}
            variant="title"
            style={{ color: theme.accent }}
          />
        </Row>
      </Card>

      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <T variant="small" muted style={{ flexShrink: 1 }}>
          Everyone shared everything?
        </T>
        <Button
          title="Split it all"
          icon="everyone"
          kind="secondary"
          small
          onPress={() => dispatch({ type: 'shareEverything' })}
        />
      </Row>

      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {bill.items.map((item, i) => {
          const itemShares = shares[item.id] ?? {};
          const mine = !!itemShares[selected.id];
          const sharers = people.map((p, index) => ({ p, index })).filter(({ p }) => itemShares[p.id]);
          const excluded = excludedByPrefs(selected, item);
          return (
            <Appear key={item.id} index={i}>
              {i > 0 ? <Divider /> : null}
              <PressableScale
                scaleTo={0.98}
                onPress={() => dispatch({ type: 'toggleShare', itemId: item.id, personId: selected.id })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: mine }}
                style={{ paddingVertical: 12, gap: 8, opacity: excluded && !mine ? 0.45 : 1 }}>
                <Row style={{ flexWrap: 'nowrap', gap: 12 }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: mine ? theme.accent : theme.backgroundSelected,
                      backgroundColor: mine ? theme.accent : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {mine ? (
                      <Animated.View entering={ZoomIn.springify().damping(12)} exiting={ZoomOut.duration(120)}>
                        <Icon name="check" size={14} color={theme.onAccent} />
                      </Animated.View>
                    ) : null}
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Row style={{ flexWrap: 'nowrap', gap: 6 }}>
                      <DietMark diet={item.diet} size={12} />
                      <T style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={2}>
                        {item.quantity > 1 ? `${item.quantity} × ` : ''}
                        {item.name}
                      </T>
                    </Row>
                    <Row style={{ gap: 6 }}>
                      {item.category === 'alcohol' ? <Tag label="Alcohol" icon="drink" /> : null}
                      {excluded ? <Tag label={`Skipped for ${selected.name}`} tone="accent" /> : null}
                      {sharers.length === 0 ? (
                        <T variant="small" muted>
                          Nobody yet
                        </T>
                      ) : sharers.length === people.length ? (
                        <T variant="small" muted>
                          Everyone
                        </T>
                      ) : (
                        <AvatarStack people={sharers.map(({ p, index }) => ({ name: p.name, index }))} />
                      )}
                    </Row>
                  </View>
                  <T style={{ fontWeight: '700' }}>{money(item.amount)}</T>
                </Row>
                <Pressable
                  onPress={() => dispatch({ type: 'shareWithEveryone', itemId: item.id })}
                  hitSlop={6}
                  accessibilityRole="button"
                  style={{ alignSelf: 'flex-start', marginLeft: 36 }}>
                  <T variant="small" style={{ color: theme.accent, fontWeight: '700' }}>
                    Split with everyone
                  </T>
                </Pressable>
              </PressableScale>
            </Appear>
          );
        })}
      </Card>

      {result.warnings.map((w) => (
        <Banner key={w} tone="warn">
          {w}
        </Banner>
      ))}
      <Banner tone="info">
        &quot;Split with everyone&quot; leaves out people marked no alcohol or veg only for those items.
      </Banner>
    </Screen>
  );
}
