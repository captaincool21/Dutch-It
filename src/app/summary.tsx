import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, ScrollView, Share, View } from 'react-native';

import {
  Appear,
  Avatar,
  Banner,
  Button,
  Card,
  Divider,
  Field,
  Icon,
  Money,
  PressableScale,
  Row,
  Screen,
  SectionHeader,
  T,
  Tag,
} from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { computeSplit, formatMoney } from '@/lib/split';
import type { PersonResult } from '@/lib/types';
import { isValidUpiId, reminderMessage, upiPayLink } from '@/lib/upi';
import { useSession } from '@/state/session';

export default function SummaryScreen() {
  const { state, dispatch } = useSession();
  const theme = useTheme();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [upiError, setUpiError] = useState<string | null>(null);
  const { bill, people, shares, payerId, payerUpi = '' } = state;
  if (!bill || people.length === 0) return <Redirect href="/" />;

  const result = computeSplit(bill, people, shares);
  const indexOf = (id: string) => people.findIndex((p) => p.id === id);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? '?';
  const money = (v: number) => formatMoney(v, bill.currency);
  const balanced = result.unassignedItemIds.length === 0 && result.allocatedTotal === result.billTotal;
  const payer = people.find((p) => p.id === payerId);
  const upiOk = isValidUpiId(payerUpi);
  const place = bill.restaurant.trim();
  const canOpenUpi = Platform.OS !== 'web';

  const shareSummary = () => {
    const lines = result.people.map((r) => `• ${name(r.personId)}: ${money(r.total)}`);
    const pay = payer ? `\n\nPay ${payer.name}${upiOk ? ` on UPI: ${payerUpi.trim()}` : ''}` : '';
    Share.share({
      message: `*${place || 'Our bill'}*: ${money(result.billTotal)}\n${lines.join('\n')}${pay}\n\nSplit fairly with Dutch It`,
    });
  };

  const remind = (r: PersonResult) =>
    Share.share({
      message: reminderMessage({
        to: name(r.personId),
        amount: money(r.total),
        place,
        payerName: payer?.name ?? 'whoever paid',
        upiId: upiOk ? payerUpi.trim() : undefined,
      }),
    });

  const payByUpi = async (r: PersonResult) => {
    if (!payer || !upiOk) return;
    const url = upiPayLink({
      upiId: payerUpi,
      payeeName: payer.name,
      amount: r.total,
      note: place ? `Dutch It: ${place}` : 'Dutch It bill',
    });
    try {
      await Linking.openURL(url);
    } catch {
      setUpiError('No UPI app opened. Pay using the UPI ID instead.');
    }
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
      <View style={{ backgroundColor: theme.accentSoft, borderRadius: 24, padding: 20, gap: 4 }}>
        <T variant="small" muted numberOfLines={1}>
          {place || 'Bill total'}
        </T>
        <Money value={result.billTotal} currency={bill.currency} variant="display" />
        <T variant="small" muted>
          Split between {people.length} {people.length === 1 ? 'person' : 'people'}
        </T>
      </View>

      {balanced ? (
        <Banner tone="ok">Everyone&apos;s shares add up exactly to the bill.</Banner>
      ) : (
        <Banner tone="warn">
          Shares add up to {money(result.allocatedTotal)}, not {money(result.billTotal)}. Go back and check every item
          is claimed.
        </Banner>
      )}
      {result.warnings.map((w) => (
        <Banner key={w} tone="warn">
          {w}
        </Banner>
      ))}

      <SectionHeader title="Who paid the bill?" subtitle="Everyone else pays them back." />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 14, paddingVertical: 2 }}>
        {people.map((p, index) => {
          const on = p.id === payerId;
          return (
            <PressableScale
              key={p.id}
              scaleTo={0.92}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => dispatch({ type: 'setPayer', personId: p.id })}
              style={{ alignItems: 'center', gap: 4, width: 76, opacity: payerId && !on ? 0.6 : 1 }}>
              <Avatar name={p.name} index={index} size={44} ring={on} />
              <T variant="small" numberOfLines={1} style={{ fontWeight: on ? '700' : '500' }}>
                {p.name}
              </T>
            </PressableScale>
          );
        })}
      </ScrollView>

      {payer ? (
        <Appear>
          <Field
            label={`${payer.name}'s UPI ID (optional)`}
            placeholder="name@okaxis"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={payerUpi}
            onChangeText={(t) => {
              setUpiError(null);
              dispatch({ type: 'setPayerUpi', upi: t });
            }}
          />
          {payerUpi && !upiOk ? (
            <T variant="small" style={{ color: theme.danger, marginTop: 4 }}>
              That doesn&apos;t look like a UPI ID yet.
            </T>
          ) : null}
        </Appear>
      ) : null}
      {upiError ? <Banner tone="warn">{upiError}</Banner> : null}

      {result.people.map((r, i) => {
        const isPayer = r.personId === payerId;
        const expanded = !!open[r.personId];
        const getsBack = result.allocatedTotal - r.total;
        const lines = r.items.length + r.charges.length + r.adjustments.length;
        return (
          <Appear key={r.personId} index={i}>
            <Card>
              <PressableScale
                scaleTo={0.99}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${name(r.personId)} owes ${money(r.total)}. ${expanded ? 'Hide' : 'Show'} details`}
                onPress={() => setOpen((o) => ({ ...o, [r.personId]: !o[r.personId] }))}>
                <Row style={{ flexWrap: 'nowrap', gap: 12 }}>
                  <Avatar name={name(r.personId)} index={indexOf(r.personId)} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="heading" numberOfLines={1}>
                      {name(r.personId)}
                    </T>
                    {isPayer ? (
                      <Tag label={`Gets back ${money(getsBack)}`} icon="wallet" tone="accent" />
                    ) : r.adjustments.some((a) => a.amount < 0) ? (
                      <Tag label="On the group" icon="gift" tone="accent" />
                    ) : (
                      <T variant="small" muted>
                        {expanded ? 'Hide details' : `${lines} line${lines === 1 ? '' : 's'} · tap for details`}
                      </T>
                    )}
                  </View>
                  <Money value={r.total} currency={bill.currency} variant="title" style={{ color: theme.accent }} />
                  <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={18} color={theme.textSecondary} />
                </Row>
              </PressableScale>

              {expanded ? (
                <Appear style={{ gap: 6 }}>
                  <Divider />
                  {r.items.map((l, k) => (
                    <Row key={`i${k}`} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                      <T variant="small" style={{ flexShrink: 1 }}>
                        {l.label}
                      </T>
                      <T variant="small">{money(l.amount)}</T>
                    </Row>
                  ))}
                  {r.charges.map((l, k) => (
                    <Row key={`c${k}`} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                      <T variant="small" muted style={{ flexShrink: 1 }}>
                        {l.label}
                      </T>
                      <T variant="small" muted>
                        {money(l.amount)}
                      </T>
                    </Row>
                  ))}
                  {r.adjustments.map((l, k) => (
                    <Row key={`a${k}`} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                      <T variant="small" style={{ flexShrink: 1, color: theme.accent }}>
                        {l.label}
                      </T>
                      <T variant="small" style={{ color: theme.accent }}>
                        {money(l.amount)}
                      </T>
                    </Row>
                  ))}
                </Appear>
              ) : null}

              {!isPayer && r.total > 0 ? (
                <Row style={{ flexWrap: 'nowrap' }}>
                  {payer && upiOk && canOpenUpi ? (
                    <View style={{ flex: 1 }}>
                      <Button title={`Pay ${money(r.total)}`} icon="wallet" small onPress={() => payByUpi(r)} />
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <Button title="Remind" icon="chat" kind="secondary" small onPress={() => remind(r)} />
                  </View>
                </Row>
              ) : null}
            </Card>
          </Appear>
        );
      })}

      {payer && upiOk && !canOpenUpi ? (
        <T variant="small" muted style={{ textAlign: 'center' }}>
          On a phone, everyone gets a Pay button that opens their UPI app with the amount filled in.
        </T>
      ) : null}
    </Screen>
  );
}
