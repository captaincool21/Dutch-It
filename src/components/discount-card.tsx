import { useState } from 'react';

import { Button, Card, Divider, Money, Row, Segmented, T } from '@/components/kit';
import { MoneyInput } from '@/components/money-input';
import { formatMoney, offerAmount, totalBeforeOffer } from '@/lib/split';
import type { Bill, ChargeScope, Offer } from '@/lib/types';
import { useSession } from '@/state/session';

const MODES: { value: Offer['mode']; label: string }[] = [
  { value: 'off', label: 'Amount off' },
  { value: 'percent', label: '% off' },
  { value: 'paid', label: 'I paid' },
];
const SCOPES: { value: ChargeScope; label: string }[] = [
  { value: 'all', label: 'Whole bill' },
  { value: 'food', label: 'Not on alcohol' },
];

/** A card offer, coupon or app discount. Changes what is split, not the printed bill. */
export function DiscountCard({ bill }: { bill: Bill }) {
  const { dispatch } = useSession();
  // Switching how it is typed keeps the discount as it is until a new number is entered.
  const [mode, setMode] = useState<Offer['mode']>(bill.offer?.mode ?? 'off');
  const [scope, setScope] = useState<ChargeScope>(bill.offer?.appliesTo ?? 'all');
  const before = totalBeforeOffer(bill);
  const { amount } = offerAmount(bill);
  const money = (v: number) => formatMoney(v, bill.currency);
  const printed = bill.charges.filter((c) => c.kind === 'discount').reduce((s, c) => s + c.amount, 0);
  const mixed = bill.items.some((i) => i.category === 'alcohol') && bill.items.some((i) => i.category !== 'alcohol');

  const save = (next: Offer['mode'], value: number | undefined, appliesTo = scope) =>
    dispatch({ type: 'updateBill', patch: { offer: value === undefined ? null : { mode: next, value: next === 'percent' ? Math.min(value, 10000) : value, appliesTo } } });

  return (
    <Card>
      <T variant="heading">Discount or offer</T>
      <T variant="small" muted>
        {printed < 0
          ? `The bill already has ${money(-printed)} off. Add only what came off on top of that.`
          : 'A card offer, coupon or app discount. It comes off everyone\'s share fairly.'}
      </T>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Segmented options={MODES} value={mode} onChange={setMode} />
      </Row>
      <MoneyInput
        key={mode}
        label={mode === 'percent' ? 'Percent off' : mode === 'paid' ? `Amount actually paid (${bill.currency})` : `Amount off (${bill.currency})`}
        value={bill.offer?.mode === mode ? bill.offer.value : undefined}
        onChange={(v) => save(mode, v)}
      />
      {mixed && amount <= 0 ? (
        <Row style={{ flexWrap: 'nowrap' }}>
          <Segmented
            options={SCOPES}
            value={scope}
            onChange={(v) => {
              setScope(v);
              if (bill.offer) save(bill.offer.mode, bill.offer.value, v);
            }}
          />
        </Row>
      ) : null}
      {amount !== 0 ? (
        <>
          <Divider />
          <Row style={{ justifyContent: 'space-between' }}>
            <T muted>Bill</T>
            <T>{money(before)}</T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <T muted>{amount < 0 ? 'Discount' : 'Extra paid (fee or tip)'}</T>
            <T>{money(amount)}</T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">To split</T>
            <Money value={before + amount} currency={bill.currency} variant="title" />
          </Row>
          <Button title="Remove" icon="trash" kind="secondary" small onPress={() => save(mode, undefined)} />
        </>
      ) : null}
      <T variant="small" muted>
        Leave out gift cards, wallet balance and cashback that comes later: friends still owe their full share.
      </T>
    </Card>
  );
}
