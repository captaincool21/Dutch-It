import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { View } from 'react-native';

import { Avatar, Button, Card, Divider, Field, ListRow, Row, Screen, T } from '@/components/kit';
import { Balance } from '@/components/ledger-ui';
import { friendBalances, sumByCurrency } from '@/lib/ledger';
import { useLedger } from '@/state/ledger';

export default function FriendsScreen() {
  const { ledger, addFriend } = useLedger();
  const [name, setName] = useState('');
  const add = () => {
    if (!name.trim()) return;
    addFriend({ name });
    setName('');
  };
  return (
    <Screen tab>
      <T variant="title" style={{ marginTop: 8 }}>
        Friends
      </T>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <Field placeholder="Friend's name" value={name} onChangeText={setName} onSubmitEditing={add} submitBehavior="submit" />
        <Button title="Add" icon="plus" small onPress={add} disabled={!name.trim()} />
      </Row>
      {ledger.friends.length ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {ledger.friends.map((f, i) => {
            const totals = Object.entries(sumByCurrency(friendBalances(ledger, f.id)));
            return (
              <Fragment key={f.id}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  leading={<Avatar name={f.name} index={i} />}
                  title={f.name}
                  subtitle={f.upi}
                  right={
                    <View>
                      {totals.length ? totals.map(([c, a]) => <Balance key={c} amount={a} currency={c} you />) : <Balance amount={0} currency="INR" />}
                    </View>
                  }
                  onPress={() => router.push({ pathname: '/friend/[id]', params: { id: f.id } })}
                />
              </Fragment>
            );
          })}
        </Card>
      ) : (
        <Card>
          <T muted style={{ textAlign: 'center' }}>
            Friends you add here can go in any group. You can also split one-off costs with them.
          </T>
        </Card>
      )}
    </Screen>
  );
}
