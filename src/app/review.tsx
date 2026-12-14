import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import {
  Appear,
  Banner,
  Button,
  Card,
  DietToggle,
  Divider,
  Field,
  Icon,
  IconButton,
  Money,
  Row,
  Screen,
  SectionHeader,
  Segmented,
  T,
  type IconName,
} from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { MoneyInput } from '@/components/money-input';
import { readWithAI } from '@/lib/scan';
import { billTotal, chargesTotal, checkBill, formatMoney, itemsSubtotal } from '@/lib/split';
import type { Category, ChargeScope, Diet } from '@/lib/types';
import { useSession } from '@/state/session';

const CATEGORIES: { value: Category; label: string; icon?: IconName }[] = [
  { value: 'food', label: 'Food' },
  { value: 'alcohol', label: 'Drink', icon: 'drink' },
  { value: 'other', label: 'Other' },
];
const DIETS: { value: Exclude<Diet, 'unknown'>; label: string }[] = [
  { value: 'veg', label: 'Veg' },
  { value: 'nonveg', label: 'Non-veg' },
];
const SCOPES: { value: ChargeScope; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'food', label: 'Food only' },
  { value: 'alcohol', label: 'Drinks only' },
];

/** Says how the bill was read, and offers to read it again with AI. */
function ReadSourceCard() {
  const { state, dispatch } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const theme = useTheme();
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
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 10 }}>
        <Icon
          name={source === 'device' ? 'phone' : source === 'ai' ? 'sparkles' : 'pencil'}
          size={20}
          color={theme.accent}
        />
        <T variant="small" muted style={{ flexShrink: 1 }}>
          {text}
        </T>
      </Row>
      {source === 'manual' && note ? <Banner tone="warn">{note}</Banner> : null}
      {source !== 'ai' ? (
        <Button
          title={source === 'manual' ? 'Try reading with AI' : 'Read with AI instead'}
          icon="sparkles"
          kind="secondary"
          small
          onPress={readAgain}
          loading={busy}
        />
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
    <Screen
      step={1}
      footer={
        <Button
          title="Next: who was there?"
          icon="arrow"
          onPress={() => router.push('/people')}
          disabled={bill.items.length === 0}
        />
      }>
      {state.receipt ? (
        <Image
          source={{ uri: state.receipt.uri }}
          style={{ width: '100%', height: 160, borderRadius: 18 }}
          contentFit="cover"
        />
      ) : null}

      <ReadSourceCard />

      <Field
        label="Restaurant"
        placeholder="Where did you eat?"
        value={bill.restaurant}
        onChangeText={(t) => dispatch({ type: 'updateBill', patch: { restaurant: t } })}
      />

      <SectionHeader
        title={`Items · ${bill.items.length}`}
        subtitle="Mark drinks and veg / non-veg dishes so preferences work."
      />
      {bill.items.map((item, i) => (
        <Appear key={item.id} index={i}>
          <Card>
            <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
              <Field
                placeholder="Item name"
                value={item.name}
                onChangeText={(t) => dispatch({ type: 'updateItem', id: item.id, patch: { name: t } })}
              />
              <IconButton
                icon="trash"
                label={`Remove ${item.name || 'item'}`}
                tone="danger"
                onPress={() => dispatch({ type: 'removeItem', id: item.id })}
              />
            </Row>
            <Row style={{ flexWrap: 'nowrap' }}>
              <View style={{ width: 64 }}>
                <Field
                  label="Qty"
                  value={String(item.quantity)}
                  keyboardType="number-pad"
                  onChangeText={(t) => {
                    const n = parseInt(t, 10);
                    dispatch({
                      type: 'updateItem',
                      id: item.id,
                      patch: { quantity: Number.isFinite(n) && n > 0 ? n : 1 },
                    });
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <MoneyInput
                  label={`Amount (${cur})`}
                  value={item.amount}
                  onChange={(v) => dispatch({ type: 'updateItem', id: item.id, patch: { amount: v ?? 0 } })}
                />
              </View>
            </Row>
            <Row style={{ flexWrap: 'nowrap' }}>
              <Segmented
                options={CATEGORIES}
                value={item.category}
                onChange={(v) => dispatch({ type: 'updateItem', id: item.id, patch: { category: v } })}
              />
              {DIETS.map((d) => (
                <DietToggle
                  key={d.value}
                  diet={d.value}
                  selected={item.diet === d.value}
                  onPress={() =>
                    dispatch({
                      type: 'updateItem',
                      id: item.id,
                      patch: { diet: item.diet === d.value ? 'unknown' : d.value },
                    })
                  }
                />
              ))}
            </Row>
          </Card>
        </Appear>
      ))}
      <Button title="Add item" icon="plus" kind="secondary" onPress={() => dispatch({ type: 'addItem' })} />

      <SectionHeader
        title="Taxes and charges"
        subtitle="Say what each charge is on. In India GST is usually on food and VAT on alcohol."
      />
      {bill.charges.map((charge) => (
        <Appear key={charge.id}>
          <Card>
            <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
              <Field
                placeholder="e.g. CGST 2.5%"
                value={charge.label}
                onChangeText={(t) => dispatch({ type: 'updateCharge', id: charge.id, patch: { label: t } })}
              />
              <View style={{ width: 110 }}>
                <MoneyInput
                  allowNegative
                  value={charge.amount}
                  onChange={(v) => dispatch({ type: 'updateCharge', id: charge.id, patch: { amount: v ?? 0 } })}
                />
              </View>
              <IconButton
                icon="trash"
                label={`Remove ${charge.label || 'charge'}`}
                tone="danger"
                onPress={() => dispatch({ type: 'removeCharge', id: charge.id })}
              />
            </Row>
            <Row style={{ flexWrap: 'nowrap' }}>
              <T variant="label">On</T>
              <Segmented
                options={SCOPES}
                value={charge.appliesTo}
                onChange={(v) => dispatch({ type: 'updateCharge', id: charge.id, patch: { appliesTo: v } })}
              />
            </Row>
          </Card>
        </Appear>
      ))}
      <Button title="Add tax or charge" icon="plus" kind="secondary" onPress={() => dispatch({ type: 'addCharge' })} />

      <Card style={{ marginTop: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted>Items</T>
          <T>{formatMoney(itemsSubtotal(bill), cur)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted>Taxes and charges</T>
          <T>{formatMoney(chargesTotal(bill), cur)}</T>
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading">Adds up to</T>
          <Money value={billTotal(bill)} currency={cur} variant="title" />
        </Row>
        <MoneyInput
          label="Total printed on the bill"
          value={bill.printedTotal}
          onChange={(v) => dispatch({ type: 'updateBill', patch: { printedTotal: v } })}
        />
      </Card>

      {problems.length ? (
        problems.map((p) => (
          <Banner key={p} tone="warn">
            {p}
          </Banner>
        ))
      ) : bill.printedTotal !== undefined ? (
        <Banner tone="ok">Everything adds up to the printed total.</Banner>
      ) : null}
    </Screen>
  );
}
