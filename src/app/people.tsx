import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import {
  Appear,
  Avatar,
  Banner,
  Button,
  Card,
  Chip,
  DietMark,
  Divider,
  Field,
  Icon,
  IconButton,
  Row,
  Screen,
  SectionHeader,
  T,
  Tag,
} from '@/components/kit';
import { InviteCard, RoomStatus } from '@/components/room-parts';
import { useTheme } from '@/hooks/use-theme';
import { ME } from '@/lib/ledger';
import { cleanName, sameName, similarName } from '@/lib/names';
import { freePlace } from '@/lib/room-client';
import { useLedger } from '@/state/ledger';
import { useSession } from '@/state/session';

export default function PeopleScreen() {
  const { state, dispatch } = useSession();
  const { room } = state;
  const { ledger } = useLedger();
  const theme = useTheme();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [maybe, setMaybe] = useState<{ name: string; like: string } | null>(null);
  const [freed, setFreed] = useState<string | null>(null);
  if (!state.bill) return <Redirect href="/" />;
  if (room && !room.host) return <Redirect href="/assign" />;

  const groups = ledger.groups.filter((g) => !g.deletedAt);
  const pickGroup = (id: string) => {
    const group = groups.find((g) => g.id === id);
    if (!group) return;
    dispatch({
      type: 'useGroup',
      groupId: id,
      people: group.memberIds.map((m) => {
        const f = ledger.friends.find((x) => x.id === m);
        return { id: m, name: m === ME ? ledger.me.name : (f?.name ?? 'Someone'), noAlcohol: !!f?.noAlcohol, vegOnly: !!f?.vegOnly };
      }),
    });
  };

  // One person, one place: a second "Asha" has to be told apart from the first.
  const add = (sure = false) => {
    setProblem(null);
    setMaybe(null);
    const wanted = room ? cleanName(name) : name.trim();
    if (!wanted) return setProblem(name.trim() ? 'Use a real name, so friends know who that is.' : null);
    const same = sameName(state.people, wanted);
    if (same) return setProblem(`${same.name} is already on the bill. If this is someone else, add an initial.`);
    const like = sure ? undefined : similarName(state.people, wanted);
    if (like) return setMaybe({ name: wanted, like: like.name });
    dispatch({ type: 'addPerson', name: wanted });
    setName('');
  };

  const letRejoin = async (id: string, who: string) => {
    if (!room) return;
    setProblem(null);
    try {
      await freePlace(room.code, id);
      setFreed(who);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen
      step={2}
      footer={
        <Button
          title={state.people.length === 0 ? 'Add at least one person' : 'Next: who had what?'}
          icon={state.people.length === 0 ? undefined : 'arrow'}
          onPress={() => router.push('/assign')}
          disabled={state.people.length === 0}
        />
      }>
      <RoomStatus />
      <InviteCard />

      {groups.length && !room ? (
        <>
          <SectionHeader title="Start from a group" subtitle="Brings in its members. Remove anyone who wasn't there." />
          <Row>
            {groups.map((g) => (
              <Chip key={g.id} label={g.name} selected={state.groupId === g.id} onPress={() => pickGroup(g.id)} />
            ))}
          </Row>
        </>
      ) : null}

      <SectionHeader
        title="Who was there?"
        subtitle="Include yourself, and anyone without a phone. “It's on us” means the group covers that person, say for a birthday."
      />
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field
          placeholder="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={() => add()}
          returnKeyType="done"
          submitBehavior="submit"
        />
        <Button title="Add" icon="plus" small onPress={() => add()} disabled={!name.trim()} />
      </Row>
      {problem ? <Banner tone="warn">{problem}</Banner> : null}
      {freed ? <Banner tone="ok">{freed} can now open the link again and take their place from another phone.</Banner> : null}
      {maybe ? (
        <Card>
          <T>
            Is {maybe.name} the same person as {maybe.like}?
          </T>
          <Row>
            <Button
              title="Same person"
              kind="secondary"
              small
              onPress={() => {
                setMaybe(null);
                setName('');
              }}
            />
            <Button title={`Add ${maybe.name}`} icon="plus" small onPress={() => add(true)} />
          </Row>
        </Card>
      ) : null}

      {state.people.length > 0 ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {state.people.map((p, index) => (
            <Appear key={p.id} index={0}>
              {index > 0 ? <Divider /> : null}
              <View style={{ paddingVertical: 12, gap: 10 }}>
                <Row style={{ flexWrap: 'nowrap', gap: 12 }}>
                  <Avatar name={p.name} index={index} />
                  <T variant="heading" style={{ flex: 1 }} numberOfLines={1}>
                    {p.name}
                  </T>
                  {p.id === room?.me ? <Tag label="You" /> : room?.joined.includes(p.id) ? <Tag label="Joined" icon="ok" tone="accent" /> : null}
                  {p.id === room?.me ? null : (
                    <IconButton
                      icon="trash"
                      label={`Remove ${p.name}`}
                      tone="danger"
                      onPress={() => dispatch({ type: 'removePerson', id: p.id })}
                    />
                  )}
                </Row>
                <Row style={{ paddingLeft: 48 }}>
                  <Chip
                    label="No alcohol"
                    leading={<Icon name="drink" size={14} color={p.noAlcohol ? theme.accent : theme.textSecondary} />}
                    selected={p.noAlcohol}
                    onPress={() => dispatch({ type: 'updatePerson', id: p.id, patch: { noAlcohol: !p.noAlcohol } })}
                  />
                  <Chip
                    label="Veg only"
                    leading={<DietMark diet="veg" size={12} />}
                    selected={p.vegOnly}
                    onPress={() => dispatch({ type: 'updatePerson', id: p.id, patch: { vegOnly: !p.vegOnly } })}
                  />
                  <Chip
                    label="It's on us"
                    leading={<Icon name="gift" size={14} color={p.treated ? theme.accent : theme.textSecondary} />}
                    selected={!!p.treated}
                    onPress={() => dispatch({ type: 'updatePerson', id: p.id, patch: { treated: !p.treated } })}
                  />
                  {p.id !== room?.me && room?.joined.includes(p.id) ? (
                    <Button title="Let them rejoin" icon="restart" kind="ghost" small onPress={() => letRejoin(p.id, p.name)} />
                  ) : null}
                </Row>
              </View>
            </Appear>
          ))}
        </Card>
      ) : (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Icon name="people" size={32} color={theme.textSecondary} />
          <T muted style={{ textAlign: 'center' }}>
            Nobody added yet.
          </T>
        </Card>
      )}
    </Screen>
  );
}
