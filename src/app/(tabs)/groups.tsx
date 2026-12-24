import { router } from 'expo-router';
import { Fragment } from 'react';

import { Button, Card, Divider, IconBadge, ListRow, Screen, T } from '@/components/kit';
import { Balance } from '@/components/ledger-ui';
import { ME, netBalances } from '@/lib/ledger';
import { useLedger } from '@/state/ledger';

export default function GroupsScreen() {
  const { ledger, ready } = useLedger();
  const groups = ledger.groups.filter((g) => !g.deletedAt);
  return (
    <Screen tab>
      <T variant="title" style={{ marginTop: 8 }}>
        Groups
      </T>
      {groups.length ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {groups.map((g, i) => {
            const net = netBalances(ledger.entries.filter((e) => e.groupId === g.id));
            const mine = Object.entries(net).filter(([, m]) => m[ME]);
            return (
              <Fragment key={g.id}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  leading={<IconBadge name={g.kind === 'home' ? 'home' : 'everyone'} />}
                  title={g.name}
                  subtitle={`${g.memberIds.length} people`}
                  right={mine.length ? <Balance amount={mine[0][1][ME]} currency={mine[0][0]} you /> : <Balance amount={0} currency={g.currency} />}
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
                />
              </Fragment>
            );
          })}
        </Card>
      ) : ready ? (
        <Card>
          <T muted style={{ textAlign: 'center' }}>
            Make a group for a trip, a flat, a hostel room or the office lunch crowd, and Dutch It keeps the running
            balance.
          </T>
        </Card>
      ) : null}
      <Button title="New group" icon="plus" onPress={() => router.push('/group/edit')} />
    </Screen>
  );
}
