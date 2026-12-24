import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { Avatar, Banner, Button, Card, Divider, Field, ListRow, Row, Screen, SectionHeader, T, Tag } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { cleanName } from '@/lib/names';
import { joinSharedBill, readSharedBill, RoomCallError, type RoomReply } from '@/lib/room-client';
import { readCode } from '@/lib/rooms';
import { useLedger } from '@/state/ledger';
import { forgetBill, useSession } from '@/state/session';

type Clash = { kind: 'taken' | 'same-name' | 'similar-name'; person: { id: string; name: string; taken: boolean } };

/** Where a link or code leads: choose who you are, once, then pick your dishes. */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = readCode(params.code ?? '');
  const theme = useTheme();
  const { state, openRoom } = useSession();
  const { ledger, updateMe } = useLedger();
  const [view, setView] = useState<RoomReply | null>(null);
  const [error, setError] = useState<{ text: string; missing: boolean } | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [clash, setClash] = useState<Clash | null>(null);
  const name = typed ?? cleanName(ledger.me.name);
  const unsaved = !!state.bill && !state.room;

  const enter = useCallback(
    (v: RoomReply) => {
      openRoom(v);
      router.replace(v.you.host ? '/people' : '/assign');
    },
    [openRoom],
  );

  const look = useCallback(async () => {
    if (!code) return;
    try {
      const found = await readSharedBill(code);
      if ('same' in found) return;
      setError(null);
      setView(found);
      return found;
    } catch (e) {
      const missing = e instanceof RoomCallError && e.problem === 'missing';
      if (missing) forgetBill(code);
      setError({ text: e instanceof Error ? e.message : String(e), missing });
    }
  }, [code]);

  useEffect(() => {
    let left = false;
    // It only sets state once the server has answered.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    look().then((found) => {
      // Already on this bill from this phone: straight back to your place, never a second one.
      if (!left && found?.core && !unsaved) enter(found);
    });
    return () => {
      left = true;
    };
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const join = async (who: { personId?: string; name?: string; notSame?: boolean }) => {
    if (!code) return;
    setBusy(who.personId ?? 'new');
    setError(null);
    setClash(null);
    try {
      const joined = await joinSharedBill(code, who);
      const me = joined.people.find((p) => p.id === joined.you.personId);
      if (me && !cleanName(ledger.me.name)) updateMe({ name: me.name });
      enter(joined);
    } catch (e) {
      const known = e instanceof RoomCallError ? e : null;
      if (known?.person && (known.problem === 'taken' || known.problem === 'same-name' || known.problem === 'similar-name')) {
        setClash({ kind: known.problem, person: known.person });
        look();
      } else {
        setError({ text: e instanceof Error ? e.message : String(e), missing: known?.problem === 'missing' });
      }
    } finally {
      setBusy(null);
    }
  };

  if (!code || error?.missing) {
    return (
      <Screen>
        <Banner tone="warn">{code ? "This bill isn't open any more, or the code is wrong. Ask for a new link." : "That isn't a Dutch It code. Codes have 6 letters and numbers."}</Banner>
        <Button title="Go to the start" kind="secondary" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  if (!view) {
    return (
      <Screen>
        {error ? (
          <>
            <Banner tone="warn">{error.text}</Banner>
            <Button title="Try again" icon="restart" onPress={look} />
          </>
        ) : (
          <ActivityIndicator color={theme.accent} style={{ marginTop: 48 }} />
        )}
      </Screen>
    );
  }

  const place = view.restaurant.trim() || 'the bill';
  const warning = unsaved ? <Banner tone="warn">This closes the bill you were working on, which hasn&apos;t been shared.</Banner> : null;
  if (view.core) {
    return (
      <Screen>
        <T variant="title">You&apos;re already on {place}</T>
        {warning}
        <Button title="Open it" icon="arrow" onPress={() => enter(view)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ backgroundColor: theme.accentSoft, borderRadius: 24, padding: 20, gap: 4 }}>
        <T variant="small" muted>
          Code {view.code}
        </T>
        <T variant="display">Join {place}</T>
        <T muted>Say who you are, then pick what you had.</T>
      </View>
      {warning}
      {error ? <Banner tone="warn">{error.text}</Banner> : null}

      {clash ? (
        <Card style={{ borderColor: theme.accent }}>
          {clash.person.taken ? (
            <>
              <T variant="heading">{clash.person.name} has already joined</T>
              <T variant="small" muted>
                If that was you on another phone or browser, carry on there, or ask the host to tap &quot;Let them rejoin&quot; next to {clash.person.name}.
                {clash.kind === 'taken' ? '' : ' If you are someone else, add an initial to your name.'}
              </T>
            </>
          ) : (
            <>
              <T variant="heading">Are you the {clash.person.name} on this bill?</T>
              <Button title={`Yes, I'm ${clash.person.name}`} icon="check" onPress={() => join({ personId: clash.person.id })} loading={busy === clash.person.id} />
            </>
          )}
          {clash.kind === 'similar-name' ? (
            <Button title="No, I'm someone else" kind="secondary" onPress={() => join({ name, notSame: true })} loading={busy === 'new'} />
          ) : clash.kind === 'same-name' && !clash.person.taken ? (
            <T variant="small" muted>
              If you are someone else, add an initial to your name below.
            </T>
          ) : null}
        </Card>
      ) : null}

      <SectionHeader title="Who are you?" />
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {view.people.map((p, index) => (
          <View key={p.id} style={{ opacity: p.taken ? 0.6 : 1 }}>
            {index > 0 ? <Divider /> : null}
            <ListRow
              leading={<Avatar name={p.name} index={index} />}
              title={p.name}
              right={p.taken ? <Tag label="Joined" icon="ok" /> : busy === p.id ? <ActivityIndicator color={theme.accent} /> : undefined}
              onPress={p.taken || busy ? undefined : () => join({ personId: p.id })}
            />
          </View>
        ))}
      </Card>

      <SectionHeader title="Not on the list?" />
      <Card>
        <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
          <Field label="Your name" placeholder="Your name" value={name} onChangeText={setTyped} maxLength={40} onSubmitEditing={() => name.trim() && join({ name })} />
          <Button title="Join" small onPress={() => join({ name })} disabled={!name.trim() || !!busy} loading={busy === 'new'} />
        </Row>
      </Card>

      {Platform.OS === 'web' ? (
        <Button
          title="Open in the Dutch It app"
          icon="phone"
          kind="ghost"
          onPress={() => {
            window.location.href = `dutchit://join/${view.code}`;
          }}
        />
      ) : null}
    </Screen>
  );
}
