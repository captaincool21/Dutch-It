import { router } from 'expo-router';
import { useState } from 'react';

import { View } from 'react-native';

import { Appear, Banner, Button, Card, Icon, Row, Screen, T, type IconName } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { SAMPLE_BILL } from '@/lib/sample-bill';
import { isOnDeviceReadingAvailable } from '@/lib/ocr';
import { AiUnavailableError, pickReceipt, readOnDevice, readWithAI } from '@/lib/scan';
import type { Bill } from '@/lib/types';
import { useSession } from '@/state/session';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function HomeScreen() {
  const { dispatch } = useSession();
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

      // 1. Free and offline: read it on the phone.
      setStatus('Reading the bill on your phone…');
      let bill: Bill | null = null;
      try {
        bill = await readOnDevice(image);
      } catch {
        bill = null;
      }
      if (bill) {
        dispatch({ type: 'start', bill, source: 'device', receipt: image });
        router.push('/review');
        return;
      }

      // 2. Phone reading isn't available here (web, Expo Go) or found nothing: try AI.
      setStatus('Reading the bill with AI…');
      try {
        bill = await readWithAI(image);
        dispatch({ type: 'start', bill, source: 'ai', receipt: image });
      } catch (e) {
        // 3. Neither worked: type the items in by hand, with the photo for reference.
        const parts: string[] = [];
        if (isOnDeviceReadingAvailable()) {
          parts.push(
            "Couldn't find the items in this photo. A flat, straight-on photo in good light works best, or add the items below.",
          );
        }
        if (!(e instanceof AiUnavailableError) || parts.length === 0) parts.push(message(e));
        const empty: Bill = { restaurant: '', currency: 'INR', items: [], charges: [] };
        dispatch({ type: 'start', bill: empty, source: 'manual', receipt: image, note: parts.join(' ') });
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
    <Screen topInset>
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
  { icon: 'camera', title: 'Scan the bill', text: 'Read on your phone, free and offline. Fix anything it got wrong.' },
  { icon: 'people', title: 'Add who was there', text: 'Mark anyone who skips alcohol or eats veg only.' },
  { icon: 'check', title: 'Pick what you had', text: 'Shared dishes are split between everyone who had them.' },
  { icon: 'share', title: 'Settle on UPI', text: 'Everyone gets their exact share, with a one-tap UPI link to pay.' },
];
