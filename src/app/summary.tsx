import { Redirect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import {
  Appear,
  Avatar,
  Banner,
  Button,
  Card,
  Divider,
  Icon,
  Money,
  PeopleStrip,
  PressableScale,
  Row,
  Screen,
  T,
  Tag,
} from '@/components/kit';
import { DiscountCard } from '@/components/discount-card';
import { RoomStatus, UpiField } from '@/components/room-parts';
import { SaveSplit } from '@/components/save-split';
import { useTheme } from '@/hooks/use-theme';
import { computeSplit, formatMoney, totalBeforeOffer } from '@/lib/split';
import { ME } from '@/lib/ledger';
import { shareText } from '@/lib/share';
import type { PersonResult } from '@/lib/types';
import { isValidUpiId, reminderMessage } from '@/lib/upi';
import { useLedger } from '@/state/ledger';
import { useSession } from '@/state/session';

export default function SummaryScreen() {
  const { state, dispatch } = useSession();
  const theme = useTheme();
  const { ledger } = useLedger();
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const setUpi = useCallback((upi: string) => dispatch({ type: 'setPayerUpi', upi }), [dispatch]);
  const [discounting, setDiscounting] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const { bill, people, shares, payerId, payerUpi = '', paidBack, room } = state;
  const me = room?.me;
  const canEdit = !room || room.host;
  if (!bill || people.length === 0) return <Redirect href="/" />;

  const result = computeSplit(bill, people, shares);
  const indexOf = (id: string) => people.findIndex((p) => p.id === id);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? '?';
  const money = (v: number) => formatMoney(v, bill.currency);
  const balanced = result.unassignedItemIds.length === 0 && result.allocatedTotal === result.billTotal;
  const payer = people.find((p) => p.id === payerId);
  const upiOk = isValidUpiId(payerUpi);
  const place = bill.restaurant.trim();
  const before = totalBeforeOffer(bill);
  const off = before - result.billTotal;

  const paid = (id: string) => paidBack[id] ?? 0;
  const left = (r: PersonResult) => (r.personId === payerId ? 0 : r.total - paid(r.personId));
  const debtors = result.people.filter((r) => left(r) > 0);
  const mine = result.people.find((r) => r.personId === me);
  const unpicked = result.unassignedItemIds.length;

  const pickPayer = (id: string) => {
    dispatch({ type: 'setPayer', personId: id });
    // Fill in a UPI ID we already know, by person and never by name.
    const known = id === me || id === ME ? ledger.me.upi : ledger.friends.find((f) => f.id === id)?.upi;
    if (known && isValidUpiId(known)) dispatch({ type: 'setPayerUpi', upi: known });
  };
  const pay = (id: string) => router.push({ pathname: '/settle', params: { person: id } });

  const send = async (text: string) => {
    try {
      setNotice((await shareText(text)) === 'copied' ? { tone: 'ok', text: 'Copied. Paste it in your chat.' } : null);
    } catch (e) {
      setNotice({ tone: 'warn', text: e instanceof Error ? e.message : String(e) });
    }
  };
  const shareSummary = () => {
    const lines = result.people.map((r) => {
      const state = !payer || r.personId === payerId || r.total === 0 ? '' : left(r) <= 0 ? ' (paid)' : paid(r.personId) ? ` (${money(left(r))} left)` : '';
      return `• ${name(r.personId)}: ${money(r.total)}${state}`;
    });
    const how = payer && debtors.length ? `\n\nPay ${payer.name}${upiOk ? ` on UPI: ${payerUpi.trim()}` : ''}` : '';
    const link = room ? `\n\nOpen the bill: ${room.url}` : '';
    send(`*${place || 'Our bill'}*: ${money(result.billTotal)}${off > 0 ? ` (after ${money(off)} off)` : ''}\n${lines.join('\n')}${how}${link}\n\nSplit fairly with Dutch It`);
  };

  const remind = (r: PersonResult) =>
    send(
      reminderMessage({
        to: name(r.personId),
        amount: money(left(r)),
        place,
        payerName: payer?.name ?? 'whoever paid',
        upiId: upiOk ? payerUpi.trim() : undefined,
      }) + (room ? `\n${room.url}` : ''),
    );

  const startOver = () => {
    dispatch({ type: 'reset' });
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  /** The one thing to do next. */
  const next = !balanced ? (
    <Button
      title={unpicked ? `Pick the last ${unpicked === 1 ? 'item' : `${unpicked} items`}` : 'Check who had what'}
      icon="arrow"
      onPress={() => router.dismissTo('/assign')}
    />
  ) : !payer ? (
    canEdit ? (
      <View style={{ gap: 8 }}>
        <T variant="heading">Who paid the bill?</T>
        <PeopleStrip people={people} onPick={pickPayer} />
      </View>
    ) : (
      <View style={{ gap: 8 }}>
        <T variant="small" muted style={{ textAlign: 'center' }}>
          Nobody has said who paid the bill yet.
        </T>
        <Button title="I paid the bill" icon="wallet" onPress={() => me && pickPayer(me)} />
      </View>
    )
  ) : mine && left(mine) > 0 ? (
    <Button title={`Pay ${payer.name} ${money(left(mine))}`} icon="wallet" onPress={() => pay(mine.personId)} />
  ) : debtors.length === 0 ? (
    <Banner tone="ok">Everyone has settled up.</Banner>
  ) : me === payerId ? (
    <Button title={`Ask for ${money(debtors.reduce((s, r) => s + left(r), 0))}`} icon="chat" onPress={shareSummary} />
  ) : me ? (
    <Banner tone="ok">You&apos;re all paid up.</Banner>
  ) : debtors.length === 1 ? (
    <Button title={`${name(debtors[0].personId)} pays ${payer.name} ${money(left(debtors[0]))}`} icon="wallet" onPress={() => pay(debtors[0].personId)} />
  ) : (
    <View style={{ gap: 8 }}>
      <T variant="heading">Pay {payer.name} back: who&apos;s paying?</T>
      <PeopleStrip
        people={debtors.map((r) => ({ id: r.personId, name: name(r.personId) }))}
        colorOf={indexOf}
        role="button"
        onPick={pay}
        caption={(id) => {
          const r = debtors.find((d) => d.personId === id);
          return (
            <T variant="small" style={{ color: theme.accent, fontWeight: '700' }}>
              {r ? money(left(r)) : ''}
            </T>
          );
        }}
      />
    </View>
  );

  return (
    <Screen step={4} footer={next}>
      <RoomStatus />
      <View style={{ backgroundColor: theme.accentSoft, borderRadius: 24, padding: 20, gap: 4 }}>
        <T variant="small" muted numberOfLines={1}>
          {place || 'Bill total'}
        </T>
        <Money value={result.billTotal} currency={bill.currency} variant="display" />
        <T variant="small" muted>
          Split between {people.length} {people.length === 1 ? 'person' : 'people'}
        </T>
        {off !== 0 ? (
          <T variant="small" style={{ color: theme.accent, fontWeight: '700' }}>
            {off > 0 ? `${money(off)} off the ${money(before)} bill` : `${money(-off)} more than the ${money(before)} bill`}
          </T>
        ) : null}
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

      <Row style={{ flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Button title="Share the split" icon="share" kind="secondary" small onPress={shareSummary} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="New bill" icon="restart" kind="secondary" small onPress={startOver} />
        </View>
      </Row>
      {!canEdit ? null : discounting ? (
        <DiscountCard bill={bill} />
      ) : (
        <Button title={off ? 'Change the discount' : 'Got a discount? Add it'} icon="gift" kind="secondary" small onPress={() => setDiscounting(true)} />
      )}
      {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}

      {payer ? (
        <Appear>
          <Card>
            <T variant="heading">{payer.id === me ? 'You' : payer.name} paid the bill</T>
            {canEdit ? (
              <>
                <T variant="small" muted>
                  Not right? Pick someone else. That clears any payments marked so far.
                </T>
                <PeopleStrip people={people} selectedId={payer.id} onPick={pickPayer} />
              </>
            ) : null}
            {canEdit || payer.id === me ? (
              <UpiField
                key={payer.id}
                label={payer.id === me ? 'Your UPI ID, so friends can pay you' : `${payer.name}'s UPI ID, so friends can pay them`}
                value={payerUpi}
                onChange={setUpi}
              />
            ) : null}
          </Card>
        </Appear>
      ) : null}

      {payer ? <SaveSplit result={result} /> : null}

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
                accessibilityLabel={`${name(r.personId)}: ${money(r.total)}. ${expanded ? 'Hide' : 'Show'} details`}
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
                        {expanded ? 'Hide details' : r.offer < 0 ? `Saved ${money(-r.offer)} · tap for details` : `${lines} line${lines === 1 ? '' : 's'} · tap for details`}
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

              {!isPayer && paid(r.personId) > 0 ? (
                <Row>
                  <Tag label={left(r) === 0 ? 'Paid' : `Paid ${money(paid(r.personId))}`} icon="ok" tone="accent" />
                  {left(r) > 0 ? <Tag label={`${money(left(r))} left`} /> : null}
                  {left(r) < 0 ? <Tag label={`Paid ${money(-left(r))} too much`} icon="warning" /> : null}
                </Row>
              ) : null}
              {payer && balanced && left(r) > 0 && (canEdit || me === payerId || me === r.personId) ? (
                <Row style={{ flexWrap: 'nowrap' }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={me === payerId ? 'Mark as paid' : `Pay ${money(left(r))}`}
                      icon={me === payerId ? 'check' : 'wallet'}
                      small
                      kind={me === r.personId ? 'primary' : 'secondary'}
                      onPress={() => pay(r.personId)}
                    />
                  </View>
                  {me === r.personId ? null : (
                    <View style={{ flex: 1 }}>
                      <Button title="Remind" icon="chat" kind="secondary" small onPress={() => remind(r)} />
                    </View>
                  )}
                </Row>
              ) : null}
            </Card>
          </Appear>
        );
      })}

    </Screen>
  );
}
