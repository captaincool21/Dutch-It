import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';

import {
  Appear,
  AvatarStack,
  Banner,
  Button,
  Card,
  Chip,
  DietMark,
  Divider,
  Icon,
  Money,
  PeopleStrip,
  PressableScale,
  Row,
  Screen,
  T,
  Tag,
} from '@/components/kit';
import { RoomStatus } from '@/components/room-parts';
import { useTheme } from '@/hooks/use-theme';
import { computeSplit, excludedByPrefs, formatMoney } from '@/lib/split';
import { useSession } from '@/state/session';

export default function AssignScreen() {
  const { state, dispatch } = useSession();
  const theme = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { bill, people, shares, room } = state;
  // Someone who joined picks for themselves only. The host can also pick for people without a phone.
  const guest = !!room && !room.host;
  if (!bill || people.length === 0) return <Redirect href="/" />;

  const selected = people.find((p) => p.id === (guest ? room.me : (selectedId ?? room?.me))) ?? people[0];
  const you = selected.name === 'You' || selected.id === room?.me;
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
            disabled={unassigned > 0 && !room}
          />
        </View>
      }>
      <RoomStatus />
      {guest ? (
        <T variant="small" muted>
          {bill.restaurant.trim() || 'Shared bill'} · {people.length} people · updates by itself
        </T>
      ) : (
        <>
          <T variant="label">Who is picking?</T>
          <PeopleStrip
            people={people}
            selectedId={selected.id}
            role="tab"
            onPick={setSelectedId}
            caption={(id) => <Money value={totalOf(id)} currency={bill.currency} variant="small" muted style={{ fontSize: 11 }} />}
          />
        </>
      )}

      <Card style={{ backgroundColor: theme.accentSoft, borderColor: theme.accentSoft }}>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <View style={{ flexShrink: 1 }}>
            <T style={{ fontWeight: '700' }}>{you ? 'Your' : `${selected.name}'s`} share so far</T>
            <T variant="small" muted>
              Tap everything {you ? 'you' : selected.name} had, even if shared.
            </T>
          </View>
          <Money
            value={totalOf(selected.id)}
            currency={bill.currency}
            variant="title"
            style={{ color: theme.accent }}
          />
        </Row>
        {guest ? (
          <Row>
            <Chip
              label="No alcohol"
              leading={<Icon name="drink" size={14} color={selected.noAlcohol ? theme.accent : theme.textSecondary} />}
              selected={selected.noAlcohol}
              onPress={() => dispatch({ type: 'updatePerson', id: selected.id, patch: { noAlcohol: !selected.noAlcohol } })}
            />
            <Chip
              label="Veg only"
              leading={<DietMark diet="veg" size={12} />}
              selected={selected.vegOnly}
              onPress={() => dispatch({ type: 'updatePerson', id: selected.id, patch: { vegOnly: !selected.vegOnly } })}
            />
          </Row>
        ) : null}
      </Card>

      {guest ? null : (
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
      )}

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
                      {excluded ? <Tag label={`Skipped for ${you ? 'you' : selected.name}`} tone="accent" /> : null}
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
                {guest ? null : (
                  <Pressable
                    onPress={() => dispatch({ type: 'shareWithEveryone', itemId: item.id })}
                    hitSlop={6}
                    accessibilityRole="button"
                    style={{ alignSelf: 'flex-start', marginLeft: 36 }}>
                    <T variant="small" style={{ color: theme.accent, fontWeight: '700' }}>
                      Split with everyone
                    </T>
                  </Pressable>
                )}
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
      {guest ? null : (
        <Banner tone="info">
          &quot;Split with everyone&quot; leaves out people marked no alcohol or veg only for those items.
        </Banner>
      )}
    </Screen>
  );
}
