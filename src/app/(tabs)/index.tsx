import { router } from 'expo-router';
import { useState } from 'react';

import { View } from 'react-native';

import { Appear, Banner, Button, Card, Icon, Row, Screen, T, type IconName } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { SAMPLE_BILL } from '@/lib/sample-bill';
import { myTotals } from '@/lib/ledger';
import { pickReceipt, readBill } from '@/lib/scan';
import { formatMoney } from '@/lib/split';
import type { Bill } from '@/lib/types';
import { useLedger } from '@/state/ledger';
import { useSession } from '@/state/session';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function HomeScreen() {
  const { dispatch } = useSession();
  const { ledger, problem } = useLedger();
  const totals = myTotals(ledger);
  const list = (m: Record<string, number>) => Object.entries(m).map(([c, v]) => formatMoney(v, c)).join(' + ');
  const theme = useTheme();
  const [busy, setBusy] = useState<'camera' | 'library' | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scan = async (source: 'camera' | 'library') => {
    setError(null);
    setBusy(source);
    try {
      const image = await pickReceipt(source);
      if (!image) return;

      setStatus('Reading the bill… this can take a few seconds.');
      let bill: Bill | null = null;
      try {
        bill = await readBill(image);
      } catch (e) {
        console.warn('Bill reading failed', e);
      }
      if (bill) {
        dispatch({ type: 'start', bill, source: 'photo', receipt: image });
      } else {
        dispatch({
          type: 'start',
          bill: { restaurant: '', currency: 'INR', items: [], charges: [] },
          source: 'manual',
          receipt: image,
          note: "Couldn't find the items in this photo. A flat, straight-on photo that fills the frame works best. You can also add the items below.",
        });
      }
      router.push('/review');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
      setStatus(null);
    }
  };

  const trySample = () => {
    dispatch({ type: 'start', bill: structuredClone(SAMPLE_BILL), source: 'sample' });
    router.push('/review');
  };

  return (
    <Screen tab>
      <Row style={{ gap: 10, marginTop: 8 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: theme.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon name="split" size={20} color={theme.accent} />
        </View>
        <T variant="heading" style={{ fontSize: 20 }}>
          Dutch It
        </T>
      </Row>

      <View style={{ backgroundColor: theme.accentSoft, borderRadius: 24, padding: 20, gap: 14 }}>
        <T variant="display">Split the bill, fairly.</T>
        <T muted>Everyone pays for what they had. Taxes follow the food, so non-drinkers never pay liquor VAT.</T>
        <View style={{ gap: 10, marginTop: 4 }}>
          <Button
            title="Scan a bill"
            icon="camera"
            kind="primary"
            onPress={() => scan('camera')}
            loading={busy === 'camera'}
            disabled={!!busy}
          />
          <Button
            title="Choose a photo"
            icon="photo"
            kind="secondary"
            onPress={() => scan('library')}
            loading={busy === 'library'}
            disabled={!!busy}
          />
        </View>
        {status ? (
          <T variant="small" muted style={{ textAlign: 'center' }}>
            {status}
          </T>
        ) : null}
      </View>

      {error ? <Banner tone="warn">{error}</Banner> : null}
      {problem ? <Banner tone="warn">{problem}</Banner> : null}

      <Row style={{ flexWrap: 'nowrap' }}>
        <Card style={{ flex: 1, gap: 4 }}>
          <T variant="label">You are owed</T>
          <T variant="heading" style={{ color: theme.success }}>
            {list(totals.owed) || 'Nothing'}
          </T>
        </Card>
        <Card style={{ flex: 1, gap: 4 }}>
          <T variant="label">You owe</T>
          <T variant="heading" style={{ color: theme.danger }}>
            {list(totals.owe) || 'Nothing'}
          </T>
        </Card>
      </Row>
      <Button title="Add an expense" icon="plus" kind="secondary" onPress={() => router.push('/expense/edit')} />

      <Card>
        <T variant="label">How it works</T>
        {HOW.map((h, i) => (
          <Appear key={h.title} index={i}>
            <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 12 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: theme.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Icon name={h.icon} size={18} color={theme.accent} />
              </View>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <T style={{ fontWeight: '700' }}>
                  {i + 1}. {h.title}
                </T>
                <T variant="small" muted>
                  {h.text}
                </T>
              </View>
            </Row>
          </Appear>
        ))}
      </Card>

      <Card>
        <Row style={{ flexWrap: 'nowrap', gap: 12 }}>
          <Icon name="receipt" size={24} color={theme.textSecondary} />
          <View style={{ flexShrink: 1 }}>
            <T style={{ fontWeight: '700' }}>No bill handy?</T>
            <T variant="small" muted>
              Try it with a sample restaurant bill: food, drinks, GST and VAT.
            </T>
          </View>
        </Row>
        <Button title="Try a sample bill" kind="secondary" onPress={trySample} />
      </Card>
    </Screen>
  );
}

const HOW: { icon: IconName; title: string; text: string }[] = [
  { icon: 'camera', title: 'Scan the bill', text: 'Read on your phone, offline. Fix anything it got wrong.' },
  { icon: 'people', title: 'Add who was there', text: 'Mark anyone who skips alcohol or eats veg only.' },
  { icon: 'check', title: 'Pick what you had', text: 'Shared dishes are split between everyone who had them.' },
  { icon: 'share', title: 'Settle up', text: 'Everyone gets their exact share. Pay by UPI, or save it to a group and settle later.' },
];
