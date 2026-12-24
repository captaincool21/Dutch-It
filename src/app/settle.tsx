import * as Linking from 'expo-linking';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';

import { UpiField } from '@/components/room-parts';
import { Banner, Button, Card, IconBadge, ListRow, Row, Screen, SectionHeader, T, type IconName } from '@/components/kit';
import { MoneyInput } from '@/components/money-input';
import { checkoutStatus, isPayLink, startCheckout, type Checkout, type CheckoutMethod } from '@/lib/checkout';
import { groupDebts, ME, pairDebts, today } from '@/lib/ledger';
import { shareText } from '@/lib/share';
import { computeSplit, formatMoney } from '@/lib/split';
import { isValidUpiId, reminderMessage } from '@/lib/upi';
import { UPI_APPS, upiLinkFor, type UpiApp } from '@/lib/upi-apps';
import { useLedger } from '@/state/ledger';
import { useSession } from '@/state/session';

const GATEWAY: { method: CheckoutMethod; title: string; icon: IconName }[] = [
  { method: 'card', title: 'Card', icon: 'card' },
  { method: 'wallet', title: 'Wallet', icon: 'wallet' },
  { method: 'netbanking', title: 'Net banking', icon: 'bank' },
  { method: 'upi', title: 'UPI', icon: 'phone' },
];

/**
 * Settle one debt. Opened either for saved balances (from, to, currency, groupId)
 * or for the bill being split right now (person).
 */
export default function SettleScreen() {
  const params = useLocalSearchParams<{ from?: string; to?: string; currency?: string; groupId?: string; person?: string }>();
  const { ledger, ready, name, updateFriend, saveEntry } = useLedger();
  const { state, dispatch } = useSession();
  const setPayerUpi = useCallback((upi: string) => dispatch({ type: 'setPayerUpi', upi }), [dispatch]);

  if (params.person) {
    const personId = params.person;
    const payer = state.people.find((p) => p.id === state.payerId);
    const person = state.people.find((p) => p.id === params.person);
    if (!state.bill || !payer || !person) return <Redirect href="/" />;
    const { room } = state;
    const canEdit = !room || room.host;
    // People who joined can settle their own share, and the payer can mark what they received.
    if (!canEdit && room.me !== personId && room.me !== payer.id) return <Redirect href="/summary" />;
    const share = computeSplit(state.bill, state.people, state.shares).people.find((r) => r.personId === person.id)?.total ?? 0;
    const paid = state.paidBack[personId] ?? 0;
    if (paid > 0 && paid >= share) {
      return (
        <Screen>
          <Banner tone="ok">{`${room?.me === personId ? 'You have' : `${person.name} has`} already paid ${formatMoney(paid, state.bill.currency)}. Nothing more to pay.`}</Banner>
          <Button title="Back to the split" onPress={() => router.back()} />
          <Button title="That's wrong: mark as not paid" kind="secondary" onPress={() => dispatch({ type: 'setPaidBack', personId, amount: 0 })} />
        </Screen>
      );
    }
    return (
      <Settle
        fromName={room?.me === personId ? 'You' : person.name}
        toName={room?.me === payer.id ? 'You' : payer.name}
        owed={share - paid}
        currency={state.bill.currency}
        note={state.bill.restaurant.trim() || 'Dutch It bill'}
        upi={state.payerUpi ?? ''}
        setUpi={canEdit || room.me === payer.id ? setPayerUpi : undefined}
        canPay={room?.me !== payer.id}
        fixedAmount
        record={(amount, method) => {
          // If the bill is saved in the balances, RecordPayments copies this there.
          dispatch({ type: 'method', personId, method });
          dispatch({ type: 'setPaidBack', personId, amount: paid + amount });
          router.back();
        }}
      />
    );
  }

  const { from, to, currency = 'INR', groupId } = params;
  if (!ready) return null;
  if (!from || !to) return <Redirect href="/" />;
  const group = ledger.groups.find((g) => g.id === groupId);
  const debts = group ? groupDebts(ledger, group) : pairDebts(ledger.entries.filter((e) => !e.groupId));
  const owed = debts.find((d) => d.from === from && d.to === to && d.currency === currency)?.amount ?? 0;
  const payee = ledger.friends.find((f) => f.id === to);
  return (
    <Settle
      fromName={name(from)}
      toName={name(to)}
      owed={owed}
      currency={currency}
      note={group?.name ?? 'Dutch It'}
      upi={to === ME ? (ledger.me.upi ?? '') : (payee?.upi ?? '')}
      setUpi={to === ME ? undefined : (upi) => updateFriend(to, { upi })}
      payLink={payee?.payLink}
      canPay={from === ME}
      record={(amount, method) => {
        saveEntry({
          kind: 'payment', groupId, description: `${name(from)} paid ${to === ME ? 'you' : name(to)}`, category: 'Other',
          amount, currency, date: today(), paid: { [from]: amount }, owed: { [to]: amount }, method,
        });
        router.back();
      }}
    />
  );
}

function Settle({
  fromName, toName, owed, currency, note, upi, setUpi, payLink, canPay, fixedAmount, record,
}: {
  fromName: string;
  toName: string;
  owed: number;
  currency: string;
  note: string;
  upi: string;
  setUpi?: (upi: string) => void;
  payLink?: string;
  /** Whether the person holding the phone may be the one paying. */
  canPay: boolean;
  fixedAmount?: boolean;
  record: (amount: number, method: string) => void;
}) {
  const [amount, setAmount] = useState<number | undefined>(owed || undefined);
  // The amount is kept with it: the share can change while someone is in their UPI app.
  const [opened, setOpened] = useState<{ title: string; amount: number } | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState<CheckoutMethod | 'check' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn' | 'info'; text: string } | null>(null);
  const value = fixedAmount ? owed : (amount ?? 0);
  const rupees = currency === 'INR';
  const upiOk = isValidUpiId(upi);
  const onPhone = Platform.OS !== 'web';
  const fail = (e: unknown) => setMessage({ tone: 'warn', text: e instanceof Error ? e.message : String(e) });

  const payUpi = async (app: UpiApp, title: string) => {
    setMessage(null);
    try {
      await Linking.openURL(upiLinkFor(app, { upiId: upi, payeeName: toName, amount: value, note }));
      setOpened({ title, amount: value });
    } catch {
      setMessage({ tone: 'warn', text: app === 'any' ? `No UPI app opened. Pay ${upi.trim()} by hand instead.` : `${title} isn't installed. Try "Any UPI app".` });
    }
  };

  const openPayLink = async () => {
    if (!payLink) return;
    setMessage(null);
    try {
      await WebBrowser.openBrowserAsync(payLink.trim());
      setOpened({ title: 'Payment page', amount: value });
    } catch (e) {
      fail(e);
    }
  };

  const check = async (page: Checkout) => {
    setBusy('check');
    try {
      const s = await checkoutStatus(page.id);
      setMessage(
        s.paid
          ? { tone: 'ok', text: `Test payment of ${formatMoney(s.amount, 'INR')} completed. No real money moved, so the balance is unchanged.` }
          : { tone: 'info', text: `Not paid yet (${s.status}).` },
      );
      if (s.paid) setCheckout(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const openPage = async (page: Checkout) => {
    if (onPhone) await WebBrowser.openAuthSessionAsync(page.url, Linking.createURL('settle'));
    else await WebBrowser.openBrowserAsync(page.url);
  };

  const payGateway = async (method: CheckoutMethod) => {
    setMessage(null);
    setBusy(method);
    try {
      const page = await startCheckout({ amount: value, method, note, returnTo: onPhone ? Linking.createURL('settle') : undefined });
      setCheckout(page);
      setBusy(null);
      await openPage(page);
      if (onPhone) await check(page);
    } catch (e) {
      fail(e);
      setBusy(null);
    }
  };

  const finish = (method: string, sum = value) => {
    try {
      record(sum, method);
    } catch (e) {
      fail(e);
    }
  };

  const remind = () =>
    shareText(
      reminderMessage({ to: fromName, amount: formatMoney(value, currency), place: note, payerName: toName === 'You' ? 'me' : toName, upiId: upiOk ? upi.trim() : undefined }),
    )
      .then((how) => how === 'copied' && setMessage({ tone: 'ok', text: 'Copied. Paste it in your chat.' }))
      .catch(fail);

  return (
    <Screen>
      <Card style={{ gap: 6 }}>
        <T variant="small" muted>
          {fromName} {fromName === 'You' ? 'pay' : 'pays'} {toName === 'You' ? 'you' : toName}
        </T>
        {fixedAmount ? <T variant="display">{formatMoney(value, currency)}</T> : <MoneyInput label={`Amount (${currency})`} value={amount} onChange={setAmount} />}
        {!fixedAmount && owed > 0 && value > owed ? <T variant="small" muted>That&apos;s more than the {formatMoney(owed, currency)} owed.</T> : null}
      </Card>

      {opened ? (
        <Card>
          <T variant="heading">Did the payment go through?</T>
          <T variant="small" muted>
            {opened.title} doesn&apos;t tell Dutch It whether it worked, so check there first that {formatMoney(opened.amount, currency)} went out.
          </T>
          <Row style={{ flexWrap: 'nowrap' }}>
            <View style={{ flex: 1 }}>
              <Button title="Not yet" kind="secondary" small onPress={() => setOpened(null)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Yes, it's paid" icon="check" small onPress={() => finish(opened.title, opened.amount)} />
            </View>
          </Row>
        </Card>
      ) : null}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

      {canPay && rupees ? (
        <>
          <SectionHeader title="Pay by UPI" subtitle="Opens the app with the name and amount filled in. The money goes straight to them, with no fee from us." />
          <Card style={{ gap: 4 }}>
            {setUpi ? (
              <UpiField label={`${toName}'s UPI ID`} value={upi} onChange={setUpi} />
            ) : null}
            {upiOk && onPhone
              ? UPI_APPS.map((a) => (
                  <ListRow key={a.id} leading={<IconBadge name="phone" />} title={a.name} onPress={value > 0 ? () => payUpi(a.id, a.name) : undefined} />
                ))
              : null}
            {upiOk && !onPhone ? <T variant="small" muted>On a phone, Google Pay, PhonePe and Paytm open from here.</T> : null}
            {upiOk && !setUpi ? <T variant="small" muted>To {upi.trim()}</T> : null}
            {!upi ? <T variant="small" muted>{setUpi ? 'Add their UPI ID to pay this way.' : `Ask ${toName} to add their UPI ID on their phone. It shows up here by itself.`}</T> : null}
          </Card>

          <SectionHeader title="Card, wallet or net banking" />
          {payLink && isPayLink(payLink) ? (
            <Card style={{ paddingVertical: 4 }}>
              <ListRow leading={<IconBadge name="card" />} title={`${toName}'s payment page`} subtitle={payLink.trim()} onPress={openPayLink} />
            </Card>
          ) : null}
          <Card style={{ gap: 4 }}>
            <Banner tone="info">Test mode: this opens a real checkout page, but no money moves and nobody gets paid.</Banner>
            {GATEWAY.map((g) => (
              <ListRow
                key={g.method}
                leading={<IconBadge name={g.icon} />}
                title={g.title}
                subtitle={busy === g.method ? 'Opening the payment page…' : undefined}
                onPress={value >= 100 && !busy ? () => payGateway(g.method) : undefined}
              />
            ))}
            {checkout ? (
              <Row style={{ flexWrap: 'nowrap' }}>
                <View style={{ flex: 1 }}>
                  <Button title="Open page again" kind="secondary" small onPress={() => openPage(checkout).catch(fail)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title="Check payment" small loading={busy === 'check'} onPress={() => check(checkout)} />
                </View>
              </Row>
            ) : null}
          </Card>
        </>
      ) : null}
      {canPay && !rupees ? <Banner tone="info">Paying from the app works in rupees only. Record it below once it&apos;s paid.</Banner> : null}

      <SectionHeader title="Already paid?" subtitle="Record it so the balance updates." />
      <Row>
        {['Cash', 'UPI', 'Bank transfer', 'Card'].map((m) => (
          <Button key={m} title={m} kind="secondary" small disabled={value <= 0} onPress={() => finish(m)} />
        ))}
      </Row>
      <Button title={`Send ${fromName === 'You' ? 'the details' : `${fromName} a reminder`}`} icon="chat" kind="secondary" onPress={remind} disabled={value <= 0} />
    </Screen>
  );
}
