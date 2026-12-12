import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share } from 'react-native';

import { ACCENT, Button, Card, Chip, DANGER, Field, Row, Screen, T } from '@/components/kit';
import { useSession } from '@/state/session';

export default function PeopleScreen() {
  const { state, dispatch } = useSession();
  const [name, setName] = useState('');
  if (!state.bill) return <Redirect href="/" />;

  const add = () => {
    dispatch({ type: 'addPerson', name });
    setName('');
  };

  const shareCode = () =>
    Share.share({
      message: `Join the ${state.bill?.restaurant ?? 'dinner'} bill on Dutch It with code ${state.code}`,
    });

  return (
    <Screen
      footer={
        <Button
          title="Next: who had what?"
          onPress={() => router.push('/assign')}
          disabled={state.people.length === 0}
        />
      }>
      <Card style={{ alignItems: 'center' }}>
        <T variant="small" muted>Share code</T>
        <T variant="title" style={{ letterSpacing: 4, color: ACCENT }}>{state.code}</T>
        <T variant="small" muted style={{ textAlign: 'center' }}>
          Joining from friends&apos; phones arrives with sync. For now, add everyone here and pass the phone around.
        </T>
        <Button title="Share code" kind="secondary" onPress={shareCode} />
      </Card>

      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field
          label="Add a person"
          placeholder="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={add}
          returnKeyType="done"
        />
        <Button title="Add" onPress={add} disabled={!name.trim()} />
      </Row>

      {state.people.map((p) => (
        <Card key={p.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">{p.name}</T>
            <Pressable onPress={() => dispatch({ type: 'removePerson', id: p.id })} hitSlop={8}>
              <T variant="small" style={{ color: DANGER, fontWeight: '600' }}>Remove</T>
            </Pressable>
          </Row>
          <Row>
            <Chip
              label="No alcohol"
              selected={p.noAlcohol}
              onPress={() => dispatch({ type: 'updatePerson', id: p.id, patch: { noAlcohol: !p.noAlcohol } })}
            />
            <Chip
              label="Veg only"
              selected={p.vegOnly}
              onPress={() => dispatch({ type: 'updatePerson', id: p.id, patch: { vegOnly: !p.vegOnly } })}
            />
          </Row>
        </Card>
      ))}

      {state.people.length === 0 ? (
        <T muted variant="small">Add everyone who was at the table, including yourself.</T>
      ) : null}
    </Screen>
  );
}
