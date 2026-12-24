import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Field, IconBadge, ListRow, Screen, SectionHeader, T } from '@/components/kit';
import { EntryList, entryIcon, niceDate } from '@/components/ledger-ui';
import { searchEntries } from '@/lib/ledger';
import { useLedger } from '@/state/ledger';

export default function ActivityScreen() {
  const { ledger, setEntryDeleted, setGroupDeleted } = useLedger();
  const [query, setQuery] = useState('');
  const events = ledger.entries
    .flatMap((e) => [
      ...e.history.map((h) => ({ e, at: h.at, text: h.text })),
      ...e.comments.map((c) => ({ e, at: c.at, text: `Comment: ${c.text}` })),
    ])
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 40);
  const deletedEntries = ledger.entries.filter((e) => e.deletedAt);
  const deletedGroups = ledger.groups.filter((g) => g.deletedAt);

  return (
    <Screen tab>
      <T variant="title" style={{ marginTop: 8 }}>
        Activity
      </T>
      <Field placeholder="Search expenses, people, dishes, amounts" value={query} onChangeText={setQuery} />
      {query.trim() ? (
        <EntryList entries={searchEntries(ledger, query)} showGroup />
      ) : (
        <>
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {events.length ? (
              events.map((v, i) => (
                <ListRow
                  key={`${v.e.id}${i}`}
                  leading={<IconBadge name={entryIcon(v.e)} />}
                  title={v.e.description}
                  subtitle={`${niceDate(v.at)} · ${v.text}`}
                  onPress={() => router.push({ pathname: '/expense/[id]', params: { id: v.e.id } })}
                />
              ))
            ) : (
              <T muted style={{ textAlign: 'center', paddingVertical: 12 }}>
                Everything added, changed or deleted shows up here.
              </T>
            )}
          </Card>
          {deletedEntries.length || deletedGroups.length ? (
            <>
              <SectionHeader title="Recently deleted" subtitle="Restoring puts the balances back too." />
              <Card style={{ paddingVertical: 4, gap: 0 }}>
                {deletedGroups.map((g) => (
                  <ListRow
                    key={g.id}
                    leading={<IconBadge name="everyone" />}
                    title={g.name}
                    subtitle="Group"
                    right={<Button title="Restore" small kind="secondary" onPress={() => setGroupDeleted(g.id, false)} />}
                  />
                ))}
                {deletedEntries.map((e) => (
                  <ListRow
                    key={e.id}
                    leading={<IconBadge name={entryIcon(e)} />}
                    title={e.description}
                    subtitle={niceDate(e.date)}
                    right={<Button title="Restore" small kind="secondary" onPress={() => setEntryDeleted(e.id, false)} />}
                  />
                ))}
              </Card>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}
