import { useState } from 'react';
import { View } from 'react-native';

import { Card, Row, Screen, Segmented, T } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { mySpending } from '@/lib/ledger';
import { formatMoney } from '@/lib/split';
import { useLedger } from '@/state/ledger';

export default function InsightsScreen() {
  const { ledger } = useLedger();
  const theme = useTheme();
  const [by, setBy] = useState<'category' | 'month'>('category');
  const currencies = [...new Set(ledger.entries.filter((e) => !e.deletedAt).map((e) => e.currency))];
  const [picked, setPicked] = useState<string | null>(null);
  const currency = picked ?? (currencies.includes('INR') ? 'INR' : (currencies[0] ?? 'INR'));
  const data = mySpending(ledger.entries, currency, by);
  const most = Math.max(1, ...data.map((d) => d.amount));
  const total = data.reduce((s, d) => s + d.amount, 0);
  return (
    <Screen>
      <Segmented options={[{ value: 'category', label: 'By category' }, { value: 'month', label: 'By month' }]} value={by} onChange={setBy} />
      {currencies.length > 1 ? (
        <Segmented options={currencies.map((c) => ({ value: c, label: c }))} value={currency} onChange={setPicked} />
      ) : null}
      <Card>
        <T variant="label">Your share of everything</T>
        <T variant="title">{formatMoney(total, currency)}</T>
        {data.length === 0 ? <T muted>Add an expense and your spending shows up here.</T> : null}
        {data.map((d) => (
          <View key={d.key} style={{ gap: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="small">{d.key}</T>
              <T variant="small">{formatMoney(d.amount, currency)}</T>
            </Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.backgroundElement }}>
              <View style={{ height: 8, borderRadius: 4, width: `${Math.max(1, (d.amount / most) * 100)}%`, backgroundColor: theme.accent }} />
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
