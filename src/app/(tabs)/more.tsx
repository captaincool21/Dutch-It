import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Card, Field, IconBadge, ListRow, Screen, SectionHeader, Segmented, T } from '@/components/kit';
import { shareFile } from '@/lib/files';
import { parseBackup, toCsv, today, type Ledger } from '@/lib/ledger';
import { isValidUpiId } from '@/lib/upi';
import { setLook, useLook } from '@/state/appearance';
import { useLedger } from '@/state/ledger';

export default function MoreScreen() {
  const { ledger, updateMe, replaceAll } = useLedger();
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Ledger | null>(null);
  const look = useLook();
  const upi = ledger.me.upi ?? '';

  const share = async (name: string, content: string, type: string) => {
    setMessage(null);
    try {
      await shareFile(name, content, type);
    } catch (e) {
      setMessage({ tone: 'warn', text: e instanceof Error ? e.message : 'The file could not be shared.' });
    }
  };
  const check = () => {
    setMessage(null);
    try {
      setFound(parseBackup(text));
    } catch (e) {
      setFound(null);
      setMessage({ tone: 'warn', text: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <Screen tab>
      <T variant="title" style={{ marginTop: 8 }}>
        More
      </T>
      <Card>
        <Field label="Your name" value={ledger.me.name} onChangeText={(t) => updateMe({ name: t })} />
        <Field
          label="Your UPI ID (added to reminders)"
          placeholder="name@okaxis"
          autoCapitalize="none"
          autoCorrect={false}
          value={upi}
          onChangeText={(t) => updateMe({ upi: t })}
        />
        {upi && !isValidUpiId(upi) ? <T variant="small" muted>That doesn&apos;t look like a UPI ID yet.</T> : null}
      </Card>
      <Card>
        <T variant="heading">Appearance</T>
        <Segmented
          options={[
            { value: 'system', label: 'Auto', icon: 'phone' },
            { value: 'light', label: 'Light', icon: 'sun' },
            { value: 'dark', label: 'Dark', icon: 'moon' },
          ]}
          value={look}
          onChange={setLook}
        />
      </Card>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <ListRow leading={<IconBadge name="chart" />} title="Spending" subtitle="Your share by category and month" onPress={() => router.push('/insights')} />
        <ListRow
          leading={<IconBadge name="download" />}
          title="Export to a spreadsheet"
          subtitle="All expenses as a CSV file"
          onPress={() => share(`dutch-it-${today()}.csv`, `\uFEFF${toCsv(ledger, ledger.entries)}`, 'text/csv')}
        />
        <ListRow
          leading={<IconBadge name="upload" />}
          title="Back up"
          subtitle="Keep a copy somewhere safe. Photos aren't included."
          onPress={() => share(`dutch-it-backup-${today()}.json`, JSON.stringify(ledger), 'application/json')}
        />
        <ListRow leading={<IconBadge name="restart" />} title="Restore a backup" subtitle="Paste the contents of a backup file" onPress={() => setRestoring((r) => !r)} />
        <ListRow leading={<IconBadge name="shield" />} title="Privacy policy" subtitle="What stays on your phone and what goes online" onPress={() => router.push('/privacy')} />
      </Card>
      {restoring ? (
        <Card>
          <SectionHeader title="Restore" subtitle="This replaces everything now in the app." />
          <Field
            multiline
            placeholder="Paste the backup here"
            value={text}
            onChangeText={(t) => {
              setText(t);
              setFound(null);
            }}
            style={{ minHeight: 90, maxHeight: 160 }}
          />
          {found ? (
            <>
              <Banner tone="warn">
                {`Replace what's here (${ledger.entries.length} entries, ${ledger.groups.length} groups) with this backup (${found.entries.length} entries, ${found.groups.length} groups)? This can't be undone.`}
              </Banner>
              <Button
                title="Replace everything"
                onPress={() => {
                  replaceAll(found);
                  setRestoring(false);
                  setText('');
                  setFound(null);
                  setMessage({ tone: 'ok', text: 'Backup restored.' });
                }}
              />
            </>
          ) : (
            <Button title="Check backup" kind="secondary" onPress={check} disabled={!text.trim()} />
          )}
        </Card>
      ) : null}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
    </Screen>
  );
}
