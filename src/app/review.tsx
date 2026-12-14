import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { Banner, Button, Card, Chip, Field, Row, Screen, T, DANGER } from '@/components/kit';
import { MoneyInput } from '@/components/money-input';
import { readWithAI } from '@/lib/scan';
import { billTotal, chargesTotal, checkBill, formatMoney, itemsSubtotal } from '@/lib/split';
import type { Category, ChargeScope, Diet } from '@/lib/types';
import { useSession } from '@/state/session';

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'alcohol', label: 'Alcohol' },
  { value: 'other', label: 'Other' },
];
const DIETS: { value: Diet; label: string }[] = [
  { value: 'veg', label: 'Veg' },
  { value: 'nonveg', label: 'Non-veg' },
];
const SCOPES: { value: ChargeScope; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'food', label: 'Food only' },
  { value: 'alcohol', label: 'Alcohol only' },
];

function RemoveLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8}>
      <T variant="small" style={{ color: DANGER, fontWeight: '600' }}>Remove</T>
    </Pressable>
  );
}

/** Says how the bill was read, and offers to read it again with AI. */
function ReadSourceCard() {
  const { state, dispatch } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { receipt, source, note } = state;
  if (!receipt || source === 'sample') return null;

  const readAgain = async () => {
    setError(null);
    setBusy(true);
    try {
      const bill = await readWithAI(receipt);
      dispatch({ type: 'replaceBill', bill, source: 'ai' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const text =
    source === 'device'
      ? 'Read on your phone, free and offline. Check each line against the photo. If a lot is wrong, try AI.'
      : source === 'ai'
        ? 'Read with AI. Check each line against the photo.'
        : "This bill couldn't be read automatically, so add the items by hand using the photo above.";

  return (
    <Card>
      <T variant="small" muted>{text}</T>
      {source === 'manual' && note ? <Banner tone="warn">{note}</Banner> : null}
      {source !== 'ai' ? (
        <Button title={source === 'manual' ? 'Try reading with AI' : 'Read with AI instead'} kind="secondary" onPress={readAgain} loading={busy} />
      ) : null}
      {error ? <Banner tone="warn">{error}</Banner> : null}
    </Card>
  );
}

export default function ReviewScreen() {
  const { state, dispatch } = useSession();
  const bill = state.bill;
  if (!bill) return <Redirect href="/" />;

  const problems = checkBill(bill);
  const cur = bill.currency;

  return (
    <Screen footer={<Button title="Next: who was there?" onPress={() => router.push('/people')} disabled={bill.items.length === 0} />}>
      <T muted variant="small">
        Check what was read from the bill and fix anything that looks wrong. Tag drinks as alcohol and dishes as veg
        or non-veg so preferences work.
      </T>

      {state.receipt ? (
        <Image source={{ uri: state.receipt.uri }} style={{ width: '100%', height: 180, borderRadius: 12 }} contentFit="cover" />
      ) : null}

      <ReadSourceCard />

      <Card>
        <Field
          label="Restaurant"
          value={bill.restaurant}
          onChangeText={(t) => dispatch({ type: 'updateBill', patch: { restaurant: t } })}
        />
      </Card>

      <T variant="heading">Items ({bill.items.length})</T>
      {bill.items.map((item) => (
        <Card key={item.id}>
          <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
            <Field
              label="Item"
              value={item.name}
              onChangeText={(t) => dispatch({ type: 'updateItem', id: item.id, patch: { name: t } })}
            />
            <Field
              label="Qty"
              value={String(item.quantity)}
              keyboardType="number-pad"
              style={{ width: 56, flexGrow: 0 }}
              onChangeText={(t) => {
                const n = parseInt(t, 10);
                dispatch({ type: 'updateItem', id: item.id, patch: { quantity: Number.isFinite(n) && n > 0 ? n : 1 } });
              }}
            />
            <MoneyInput
              label="Amount"
              value={item.amount}
              onChange={(v) => dispatch({ type: 'updateItem', id: item.id, patch: { amount: v ?? 0 } })}
            />
          </Row>
          <Row>
            {CATEGORIES.map((c) => (
              <Chip
                key={c.value}
                label={c.label}
                selected={item.category === c.value}
                onPress={() => dispatch({ type: 'updateItem', id: item.id, patch: { category: c.value } })}
              />
            ))}
            <T muted>·</T>
            {DIETS.map((d) => (
              <Chip
                key={d.value}
                label={d.label}
                selected={item.diet === d.value}
                onPress={() =>
                  dispatch({ type: 'updateItem', id: item.id, patch: { diet: item.diet === d.value ? 'unknown' : d.value } })
                }
              />
            ))}
          </Row>
          <RemoveLink onPress={() => dispatch({ type: 'removeItem', id: item.id })} />
        </Card>
      ))}
      <Button title="+ Add item" kind="secondary" onPress={() => dispatch({ type: 'addItem' })} />

      <T variant="heading">Taxes and charges</T>
      <T muted variant="small">Say what each charge is calculated on. In India GST usually applies to food and VAT to alcohol.</T>
      {bill.charges.map((charge) => (
        <Card key={charge.id}>
          <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
            <Field
              label="Charge"
              value={charge.label}
              onChangeText={(t) => dispatch({ type: 'updateCharge', id: charge.id, patch: { label: t } })}
            />
            <MoneyInput
              label="Amount"
              allowNegative
              value={charge.amount}
              onChange={(v) => dispatch({ type: 'updateCharge', id: charge.id, patch: { amount: v ?? 0 } })}
            />
          </Row>
          <Row>
            <T variant="small" muted>On:</T>
            {SCOPES.map((s) => (
              <Chip
                key={s.value}
                label={s.label}
                selected={charge.appliesTo === s.value}
                onPress={() => dispatch({ type: 'updateCharge', id: charge.id, patch: { appliesTo: s.value } })}
              />
            ))}
          </Row>
          <RemoveLink onPress={() => dispatch({ type: 'removeCharge', id: charge.id })} />
        </Card>
      ))}
      <Button title="+ Add tax or charge" kind="secondary" onPress={() => dispatch({ type: 'addCharge' })} />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted>Items</T>
          <T>{formatMoney(itemsSubtotal(bill), cur)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted>Taxes and charges</T>
          <T>{formatMoney(chargesTotal(bill), cur)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading">Adds up to</T>
          <T variant="heading">{formatMoney(billTotal(bill), cur)}</T>
        </Row>
        <MoneyInput
          label="Total printed on the bill"
          value={bill.printedTotal}
          onChange={(v) => dispatch({ type: 'updateBill', patch: { printedTotal: v } })}
        />
      </Card>

      {problems.length ? (
        problems.map((p) => <Banner key={p} tone="warn">{p}</Banner>)
      ) : bill.printedTotal !== undefined ? (
        <Banner tone="ok">Everything adds up to the printed total.</Banner>
      ) : null}
    </Screen>
  );
}
