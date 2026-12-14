import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';

import {
  Appear,
  Avatar,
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
} from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/state/session';

export default function PeopleScreen() {
  const { state, dispatch } = useSession();
  const theme = useTheme();
  const [name, setName] = useState('');
  if (!state.bill) return <Redirect href="/" />;

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'addPerson', name });
    setName('');
  };

  const shareCode = () =>
    Share.share({
      message: `Join the ${state.bill?.restaurant || 'dinner'} bill on Dutch It with code ${state.code}`,
    });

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
      <Card style={{ backgroundColor: theme.accentSoft, borderColor: theme.accentSoft }}>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <View style={{ gap: 2 }}>
            <T variant="label">Share code</T>
            <T variant="title" style={{ letterSpacing: 6, color: theme.accent }}>
              {state.code}
            </T>
          </View>
          <Button title="Share" icon="share" kind="secondary" small onPress={shareCode} />
        </Row>
        <T variant="small" muted>
          Joining from friends&apos; phones comes with sync. For now, add everyone here and pass the phone around.
        </T>
      </Card>

      <SectionHeader
        title="Who was there?"
        subtitle="Include yourself. “It's on us” means the group covers that person, say for a birthday."
      />
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field
          placeholder="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={add}
          returnKeyType="done"
          submitBehavior="submit"
        />
        <Button title="Add" icon="plus" small onPress={add} disabled={!name.trim()} />
      </Row>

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
                  <IconButton
                    icon="trash"
                    label={`Remove ${p.name}`}
                    tone="danger"
                    onPress={() => dispatch({ type: 'removePerson', id: p.id })}
                  />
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
