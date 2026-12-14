import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Card, Screen, T } from '@/components/kit';
import { SAMPLE_BILL } from '@/lib/sample-bill';
import { pickReceipt, readOnDevice, readWithAI } from '@/lib/scan';
import type { Bill } from '@/lib/types';
import { useSession } from '@/state/session';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function HomeScreen() {
  const { dispatch } = useSession();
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
        const empty: Bill = { restaurant: '', currency: 'INR', items: [], charges: [] };
        dispatch({ type: 'start', bill: empty, source: 'manual', receipt: image, note: message(e) });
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
    <Screen>
      <T variant="title">Split the bill, fairly.</T>
      <T muted>
        Snap the bill, check what was read, add who was there, and everyone picks what they had. Taxes are shared
        by what you ordered, so non-drinkers never pay liquor VAT.
      </T>

      <Card>
        <Button title="Take a photo of the bill" onPress={() => scan('camera')} loading={busy === 'camera'} disabled={!!busy} />
        <Button title="Upload a photo" kind="secondary" onPress={() => scan('library')} loading={busy === 'library'} disabled={!!busy} />
        {status ? <T variant="small" muted>{status}</T> : null}
      </Card>

      {error ? <Banner tone="warn">{error}</Banner> : null}

      <Card>
        <T variant="heading">No bill handy?</T>
        <T muted variant="small">Try the whole flow with a sample restaurant bill (food, drinks, GST and VAT).</T>
        <Button title="Try a sample bill" kind="secondary" onPress={trySample} />
      </Card>
    </Screen>
  );
}
