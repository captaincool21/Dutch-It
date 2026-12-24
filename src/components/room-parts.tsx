import { Image } from 'expo-image';
import { router } from 'expo-router';
import makeQr from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, Card, Field, Row, T } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { reduceCore } from '@/lib/bill-core';
import { ME } from '@/lib/ledger';
import { cleanName, sameName } from '@/lib/names';
import { createSharedBill } from '@/lib/room-client';
import { shareText } from '@/lib/share';
import { isValidUpiId } from '@/lib/upi';
import { useLedger } from '@/state/ledger';
import { coreOf, newId, useSession } from '@/state/session';

/** Says so when this phone has lost the shared bill. */
export function RoomStatus() {
  const { state, syncProblem } = useSession();
  if (!state.room || !syncProblem) return null;
  const { code } = state.room;
  return (
    <>
      <Banner tone="warn">{syncProblem.text}</Banner>
      {syncProblem.gone ? (
        <Button title="Join again" icon="link" kind="secondary" small onPress={() => router.replace({ pathname: '/join/[code]', params: { code } })} />
      ) : null}
    </>
  );
}

function QrCode({ text }: { text: string }) {
  const uri = useMemo(() => {
    const qr = makeQr(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createDataURL(8, 24);
  }, [text]);
  return (
    <Image
      source={{ uri }}
      accessibilityLabel="QR code to join this bill"
      style={{ width: 176, height: 176, borderRadius: 16, backgroundColor: '#FFFFFF', alignSelf: 'center' }}
      contentFit="contain"
    />
  );
}

/** Host only: turn the bill into one that friends can join, then invite them. */
export function InviteCard() {
  const { state, openRoom } = useSession();
  const { ledger, updateMe } = useLedger();
  const theme = useTheme();
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [showQr, setShowQr] = useState(false);
  const { room } = state;
  const place = state.bill?.restaurant.trim() ?? '';
  const myName = typed ?? cleanName(ledger.me.name);

  const start = async () => {
    const core = coreOf(state);
    const name = cleanName(myName);
    if (!core) return;
    if (!name) return setMessage({ tone: 'warn', text: 'Enter your name first, so friends know who you are.' });
    // The host may already be on the list: use that person instead of adding a second one.
    const same = sameName(core.people, name);
    const me = core.people.find((p) => p.id === ME) ?? same;
    if (same && me && same.id !== me.id) return setMessage({ tone: 'warn', text: `${same.name} is already on the bill. Add an initial to tell you apart.` });
    const id = me?.id ?? newId('p');
    setBusy(true);
    setMessage(null);
    try {
      const mine = reduceCore(core, me ? { type: 'updatePerson', id, patch: { name } } : { type: 'addPerson', id, name });
      const view = await createSharedBill(mine, id);
      if (!cleanName(ledger.me.name)) updateMe({ name });
      openRoom(view, true);
    } catch (e) {
      setMessage({ tone: 'warn', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const invite = async () => {
    if (!room) return;
    try {
      const how = await shareText(`Join the ${place ? `${place} bill` : 'bill'} on Dutch It and pick what you had:\n${room.url}\n\nOr enter the code ${room.code}`);
      setMessage(how === 'copied' ? { tone: 'ok', text: 'Invitation copied. Paste it in your chat.' } : null);
    } catch (e) {
      setMessage({ tone: 'warn', text: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <Card style={{ backgroundColor: theme.accentSoft, borderColor: theme.accentSoft }}>
      {room ? (
        <>
          <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <View style={{ gap: 2 }}>
              <T variant="label">Code</T>
              <T variant="title" style={{ letterSpacing: 5, color: theme.accent }}>
                {room.code}
              </T>
            </View>
            <Button title={showQr ? 'Hide QR' : 'Show QR'} kind="secondary" small onPress={() => setShowQr((s) => !s)} />
          </Row>
          {showQr ? <QrCode text={room.url} /> : null}
          <Button title="Send the link" icon="share" onPress={invite} />
          <T variant="small" muted>
            Friends open the link or enter the code, then pick their own dishes. They don&apos;t need the app.
          </T>
        </>
      ) : (
        <>
          <T variant="heading">Let friends join</T>
          <T variant="small" muted>
            They pick their own dishes on their own phones. The bill is kept online for two weeks; your photo stays on this phone.
          </T>
          <Field label="Your name" placeholder="Your name" value={myName} onChangeText={setTyped} maxLength={40} />
          <Button title="Get a link and code" icon="link" onPress={start} loading={busy} />
        </>
      )}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
    </Card>
  );
}

/** A UPI ID box that waits for a pause in typing, so nobody else sees half an ID. */
export function UpiField({ label, value, onChange }: { label: string; value: string; onChange: (upi: string) => void }) {
  const theme = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => {
      onChange(draft.trim());
      setDraft(null);
    }, 900);
    return () => clearTimeout(timer);
  }, [draft, onChange]);
  const shown = draft ?? value;
  return (
    <View style={{ gap: 4 }}>
      <Field
        label={label}
        placeholder="name@okaxis"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={shown}
        onChangeText={setDraft}
      />
      {shown && !isValidUpiId(shown) ? (
        <T variant="small" style={{ color: theme.danger }}>
          That doesn&apos;t look like a UPI ID yet.
        </T>
      ) : null}
    </View>
  );
}
