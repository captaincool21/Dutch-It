import { Redirect, router } from 'expo-router';
import { Share, View } from 'react-native';

import { Avatar, Banner, Button, Card, Divider, Row, Screen, T } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { computeSplit, formatMoney } from '@/lib/split';
import { useSession } from '@/state/session';

export default function SummaryScreen() {
  const { state, dispatch } = useSession();
  const theme = useTheme();
  const { bill, people, shares } = state;
  if (!bill || people.length === 0) return <Redirect href="/" />;

  const result = computeSplit(bill, people, shares);
  const indexOf = (id: string) => people.findIndex((p) => p.id === id);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? '?';
  const money = (v: number) => formatMoney(v, bill.currency);
  const balanced = result.unassignedItemIds.length === 0 && result.allocatedTotal === result.billTotal;

  const shareSummary = () => {
    const lines = result.people.map((r) => `${name(r.personId)}: ${money(r.total)}`);
    Share.share({
      message: `${bill.restaurant || 'Our bill'} (${money(result.billTotal)})\n${lines.join('\n')}\n\nSplit with Dutch It`,
    });
  };

  const startOver = () => {
    dispatch({ type: 'reset' });
    router.dismissAll();
  };

  return (
    <Screen
      step={4}
      footer={
        <Row style={{ flexWrap: 'nowrap' }}>
          <View style={{ flex: 1 }}>
            <Button title="New bill" icon="restart" kind="secondary" onPress={startOver} />
          </View>
          <View style={{ flex: 1.4 }}>
            <Button title="Share the split" icon="share" onPress={shareSummary} />
          </View>
        </Row>
      }>
      <View style={{ backgroundColor: theme.accent, borderRadius: 24, padding: 20, gap: 4 }}>
        <T variant="small" style={{ color: theme.onAccent, opacity: 0.9 }} numberOfLines={1}>
          {bill.restaurant || 'Bill total'}
        </T>
        <T variant="display" style={{ color: theme.onAccent }}>{money(result.billTotal)}</T>
        <T variant="small" style={{ color: theme.onAccent, opacity: 0.9 }}>
          Split between {people.length} {people.length === 1 ? 'person' : 'people'}
        </T>
      </View>

      {balanced ? (
        <Banner tone="ok">Everyone&apos;s shares add up exactly to the bill.</Banner>
      ) : (
        <Banner tone="warn">
          Shares add up to {money(result.allocatedTotal)}, not {money(result.billTotal)}. Go back and check every item is
          claimed.
        </Banner>
      )}
      {result.warnings.map((w) => (
        <Banner key={w} tone="warn">{w}</Banner>
      ))}

      {result.people.map((r) => (
        <Card key={r.personId}>
          <Row style={{ flexWrap: 'nowrap', gap: 12 }}>
            <Avatar name={name(r.personId)} index={indexOf(r.personId)} size={40} />
            <T variant="heading" style={{ flex: 1 }} numberOfLines={1}>{name(r.personId)}</T>
            <T variant="title" style={{ color: theme.accent }}>{money(r.total)}</T>
          </Row>
          {r.items.length + r.charges.length > 0 ? <Divider /> : null}
          {r.items.map((l, i) => (
            <Row key={`i${i}`} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <T variant="small" style={{ flexShrink: 1 }}>{l.label}</T>
              <T variant="small">{money(l.amount)}</T>
            </Row>
          ))}
          {r.charges.map((l, i) => (
            <Row key={`c${i}`} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <T variant="small" muted style={{ flexShrink: 1 }}>{l.label}</T>
              <T variant="small" muted>{money(l.amount)}</T>
            </Row>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
