import { Redirect, router } from 'expo-router';
import { Share, View } from 'react-native';

import { ACCENT, Banner, Button, Card, Row, Screen, T } from '@/components/kit';
import { computeSplit, formatMoney } from '@/lib/split';
import { useSession } from '@/state/session';

export default function SummaryScreen() {
  const { state, dispatch } = useSession();
  const { bill, people, shares } = state;
  if (!bill || people.length === 0) return <Redirect href="/" />;

  const result = computeSplit(bill, people, shares);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? '?';
  const money = (v: number) => formatMoney(v, bill.currency);
  const balanced = result.unassignedItemIds.length === 0 && result.allocatedTotal === result.billTotal;

  const shareSummary = () => {
    const lines = result.people.map((r) => `${name(r.personId)}: ${money(r.total)}`);
    Share.share({ message: `${bill.restaurant} (${money(result.billTotal)})\n${lines.join('\n')}\n\nSplit with Dutch It` });
  };

  const startOver = () => {
    dispatch({ type: 'reset' });
    router.dismissAll();
  };

  return (
    <Screen
      footer={
        <View style={{ gap: 8 }}>
          <Button title="Share the split" onPress={shareSummary} />
          <Button title="Start a new bill" kind="secondary" onPress={startOver} />
        </View>
      }>
      <Card>
        <T variant="small" muted>{bill.restaurant}</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading">Bill total</T>
          <T variant="heading">{money(result.billTotal)}</T>
        </Row>
      </Card>

      {balanced ? (
        <Banner tone="ok">Everyone&apos;s shares add up exactly to the bill.</Banner>
      ) : (
        <Banner tone="warn">
          Shares add up to {money(result.allocatedTotal)}, not {money(result.billTotal)}. Go back and check every item is claimed.
        </Banner>
      )}
      {result.warnings.map((w) => (
        <Banner key={w} tone="warn">{w}</Banner>
      ))}

      {result.people.map((r) => (
        <Card key={r.personId}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">{name(r.personId)}</T>
            <T variant="title" style={{ color: ACCENT, fontSize: 24 }}>{money(r.total)}</T>
          </Row>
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
