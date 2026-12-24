import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Banner, Button, Card, Chip, Field, IconBadge, ListRow, Row, Screen, SectionHeader, T } from '@/components/kit';
import { Balance, EntryList } from '@/components/ledger-ui';
import { isPayLink } from '@/lib/checkout';
import { friendBalances, ME, newestFirst } from '@/lib/ledger';
import { isValidUpiId } from '@/lib/upi';
import { useLedger } from '@/state/ledger';

export default function FriendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ledger, ready, updateFriend, removeFriend } = useLedger();
  const friend = ledger.friends.find((f) => f.id === id);
  if (!friend) return <Screen>{ready ? <Banner tone="info">This friend isn&apos;t on this device.</Banner> : null}</Screen>;

  const balances = friendBalances(ledger, id);
  const shared = ledger.entries
    .filter((e) => !e.deletedAt && (id in e.paid || id in e.owed) && (ME in e.paid || ME in e.owed))
    .sort(newestFirst);
  // Anything that mentions them, deleted or not, still needs their name.
  const used = ledger.entries.some((e) => id in e.paid || id in e.owed) || ledger.groups.some((g) => g.memberIds.includes(id));

  return (
    <Screen
      footer={<Button title="Add expense" icon="plus" onPress={() => router.push({ pathname: '/expense/edit', params: { friendId: id } })} />}>
      <Stack.Screen options={{ title: friend.name }} />
      {balances.length === 0 ? (
        <Banner tone="ok">You&apos;re settled up.</Banner>
      ) : (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {balances.map((b) => (
            <ListRow
              key={`${b.groupId}${b.currency}`}
              leading={<IconBadge name="wallet" />}
              title={ledger.groups.find((g) => g.id === b.groupId)?.name ?? 'Outside groups'}
              subtitle="Tap to settle"
              right={<Balance amount={b.amount} currency={b.currency} you />}
              onPress={() =>
                router.push({
                  pathname: '/settle',
                  params: { from: b.amount > 0 ? id : ME, to: b.amount > 0 ? ME : id, currency: b.currency, ...(b.groupId ? { groupId: b.groupId } : {}) },
                })
              }
            />
          ))}
        </Card>
      )}
      <SectionHeader title="Shared expenses" />
      <EntryList entries={shared} showGroup />
      <SectionHeader title="Details" />
      <Card>
        <Field label="Name" value={friend.name} onChangeText={(t) => updateFriend(id, { name: t })} />
        <Field label="UPI ID" placeholder="name@okaxis" autoCapitalize="none" autoCorrect={false} value={friend.upi ?? ''} onChangeText={(t) => updateFriend(id, { upi: t })} />
        {friend.upi && !isValidUpiId(friend.upi) ? <T variant="small" muted>That doesn&apos;t look like a UPI ID yet.</T> : null}
        <Field
          label="Their payment page, if they have one"
          placeholder="https://razorpay.me/@name"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          value={friend.payLink ?? ''}
          onChangeText={(t) => updateFriend(id, { payLink: t })}
        />
        {friend.payLink && !isPayLink(friend.payLink) ? <T variant="small" muted>Use a full address starting with https://</T> : null}
        <Row>
          <Chip label="No alcohol" selected={!!friend.noAlcohol} onPress={() => updateFriend(id, { noAlcohol: !friend.noAlcohol })} />
          <Chip label="Veg only" selected={!!friend.vegOnly} onPress={() => updateFriend(id, { vegOnly: !friend.vegOnly })} />
        </Row>
      </Card>
      {used ? null : (
        <View>
          <Button
            title="Remove friend"
            icon="trash"
            kind="secondary"
            onPress={() => {
              router.back();
              removeFriend(id);
            }}
          />
        </View>
      )}
    </Screen>
  );
}
