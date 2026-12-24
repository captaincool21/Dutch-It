import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Card, Chip, Field, Row, Screen, SectionHeader, T } from '@/components/kit';
import { GROUP_KINDS } from '@/components/ledger-ui';
import { ME, netBalances, type Group, type GroupKind } from '@/lib/ledger';
import { useLedger } from '@/state/ledger';

export default function EditGroupScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { ledger, ready } = useLedger();
  const group = ledger.groups.find((g) => g.id === id);
  if (!ready || (id && !group)) return null;
  return <GroupForm key={id ?? 'new'} group={group} />;
}

function GroupForm({ group }: { group?: Group }) {
  const { ledger, addFriend, saveGroup, setGroupDeleted } = useLedger();
  const [name, setName] = useState(group?.name ?? '');
  const [kind, setKind] = useState<GroupKind>(group?.kind ?? 'friends');
  const [currency, setCurrency] = useState(group?.currency ?? 'INR');
  const [members, setMembers] = useState<string[]>(group?.memberIds ?? [ME]);
  const [simplify, setSimplify] = useState(group?.simplify ?? true);
  const [friend, setFriend] = useState('');
  const [error, setError] = useState<string | null>(null);

  const entries = ledger.entries.filter((e) => e.groupId === group?.id && !e.deletedAt);
  const used = new Set(entries.flatMap((e) => Object.keys({ ...e.paid, ...e.owed })));
  const open = Object.values(netBalances(entries)).some((net) => Object.values(net).some((v) => v !== 0));

  const toggle = (fid: string) => {
    if (members.includes(fid) && used.has(fid)) {
      setError('They are part of expenses in this group, so they have to stay.');
      return;
    }
    setError(null);
    setMembers((m) => (m.includes(fid) ? m.filter((x) => x !== fid) : [...m, fid]));
  };
  const addNew = () => {
    if (!friend.trim()) return;
    const fid = addFriend({ name: friend });
    setMembers((m) => [...m, fid]);
    setFriend('');
  };
  const save = () => {
    const code = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return setError('Use a three-letter currency code, like INR or USD.');
    const gid = saveGroup({
      ...(group ?? {}),
      id: group?.id,
      name: name.trim(),
      kind,
      currency: code,
      memberIds: members,
      simplify,
    });
    if (group) router.back();
    else router.replace({ pathname: '/group/[id]', params: { id: gid } });
  };

  return (
    <Screen
      footer={<Button title={group ? 'Save' : 'Create group'} icon="check" onPress={save} disabled={!name.trim() || members.length < 2} />}>
      <Stack.Screen options={{ title: group ? 'Edit group' : 'New group' }} />
      <Field label="Name" placeholder="Goa trip, Hostel B-204, Team lunch" value={name} onChangeText={setName} />
      <Row>
        {GROUP_KINDS.map((k) => (
          <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
        ))}
      </Row>
      <SectionHeader title="Who's in it?" subtitle={members.length < 2 ? 'Add at least one friend.' : `${members.length} people, including you`} />
      <Row>
        {ledger.friends.map((f) => (
          <Chip key={f.id} label={f.name} selected={members.includes(f.id)} onPress={() => toggle(f.id)} />
        ))}
      </Row>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field placeholder="Add someone new" value={friend} onChangeText={setFriend} onSubmitEditing={addNew} submitBehavior="submit" />
        <Button title="Add" icon="plus" small onPress={addNew} disabled={!friend.trim()} />
      </Row>
      <Card>
        <Row>
          <Chip label="Simplify debts" selected={simplify} onPress={() => setSimplify((s) => !s)} />
        </Row>
        <T variant="small" muted>
          Finds the fewest payments. Someone may then pay a person they never shared a bill with; the totals stay the same.
        </T>
        <Field label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="characters" maxLength={3} />
      </Card>
      {error ? <Banner tone="warn">{error}</Banner> : null}
      {group ? (
        <>
          {open ? <Banner tone="info">This group still has open balances. Deleting it hides them; you can restore it from Activity.</Banner> : null}
          <Button
            title="Delete group"
            icon="trash"
            kind="secondary"
            onPress={() => {
              setGroupDeleted(group.id, true);
              router.dismissAll();
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}
