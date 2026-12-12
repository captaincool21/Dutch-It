import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Card, Screen, T } from '@/components/kit';
import { SAMPLE_BILL } from '@/lib/sample-bill';
import { pickReceipt, readReceipt } from '@/lib/scan';
import { useSession } from '@/state/session';

export default function HomeScreen() {
  const { dispatch } = useSession();
  const [busy, setBusy] = useState<'camera' | 'library' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scan = async (source: 'camera' | 'library') => {
    setError(null);
    setBusy(source);
    try {
      const image = await pickReceipt(source);
      if (!image) return;
      const bill = await readReceipt(image);
      dispatch({ type: 'start', bill, receiptUri: image.uri });
      router.push('/review');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const trySample = () => {
    dispatch({ type: 'start', bill: structuredClone(SAMPLE_BILL) });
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
        {busy ? <T variant="small" muted>Reading the bill. This takes a few seconds.</T> : null}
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
