import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  addDueRepeats, checkEntry, describeChange, emptyLedger, ME, today,
  type Entry, type Friend, type Group, type Ledger,
} from '@/lib/ledger';
import { load, save } from '@/lib/storage';

const KEY = 'dutchit.ledger.v1';
let counter = 0;
export const makeId = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export type EntryDraft = Omit<Entry, 'id' | 'comments' | 'history' | 'createdAt' | 'deletedAt'>;

interface Store {
  ledger: Ledger;
  /** False until saved data has been read. */
  ready: boolean;
  /** Set when saving failed, so nobody loses entries without knowing. */
  problem: string | null;
  name: (id: string) => string;
  addFriend: (friend: Omit<Friend, 'id'>) => string;
  updateFriend: (id: string, patch: Partial<Friend>) => void;
  removeFriend: (id: string) => void;
  saveGroup: (group: Omit<Group, 'id' | 'createdAt'> & { id?: string }) => string;
  setGroupDeleted: (id: string, deleted: boolean) => void;
  saveEntry: (draft: EntryDraft, id?: string) => string;
  setEntryDeleted: (id: string, deleted: boolean) => void;
  comment: (id: string, text: string) => void;
  updateMe: (patch: Partial<Ledger['me']>) => void;
  replaceAll: (ledger: Ledger) => void;
}

const Context = createContext<Store | null>(null);

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [ledger, setLedger] = useState<Ledger>(emptyLedger);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const blocked = useRef(false);

  // Read after the first render: the web page is drawn on a server, which has no saved data.
  useEffect(() => {
    let start = emptyLedger;
    let trouble: string | null = null;
    try {
      const saved = load(KEY);
      if (saved) start = JSON.parse(saved) as Ledger;
      start = addDueRepeats(start, today(), () => makeId('e'));
    } catch {
      // Never write over data that could not be read.
      blocked.current = true;
      trouble = 'Your saved groups could not be opened, so changes will not be saved. Restore a backup from the More tab.';
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLedger(start);
    setProblem(trouble);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || blocked.current) return;
    try {
      save(KEY, JSON.stringify(ledger));
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProblem('Your last change could not be saved. Check that the phone has free space.');
    }
  }, [ledger, ready]);

  const patchEntry = useCallback((id: string, fn: (e: Entry) => Entry) => {
    setLedger((l) => ({ ...l, entries: l.entries.map((e) => (e.id === id ? fn(e) : e)) }));
  }, []);

  const store = useMemo<Store>(() => {
    const now = () => new Date().toISOString();
    return {
      ledger,
      ready,
      problem,
      name: (id) => (id === ME ? 'You' : (ledger.friends.find((f) => f.id === id)?.name ?? 'Someone')),
      addFriend: (friend) => {
        const id = makeId('f');
        setLedger((l) => ({ ...l, friends: [...l.friends, { ...friend, name: friend.name.trim(), id }] }));
        return id;
      },
      updateFriend: (id, patch) =>
        setLedger((l) => ({ ...l, friends: l.friends.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
      removeFriend: (id) => setLedger((l) => ({ ...l, friends: l.friends.filter((f) => f.id !== id) })),
      saveGroup: (group) => {
        const id = group.id ?? makeId('g');
        setLedger((l) => ({
          ...l,
          groups: group.id
            ? l.groups.map((g) => (g.id === id ? { ...g, ...group, id } : g))
            : [...l.groups, { ...group, id, createdAt: now() }],
        }));
        return id;
      },
      setGroupDeleted: (id, deleted) =>
        setLedger((l) => ({ ...l, groups: l.groups.map((g) => (g.id === id ? { ...g, deletedAt: deleted ? now() : undefined } : g)) })),
      saveEntry: (draft, id) => {
        const wrong = checkEntry(draft);
        if (wrong) throw new Error(wrong);
        if (id) {
          patchEntry(id, (e) => {
            const next = { ...e, ...draft };
            return { ...next, history: [...e.history, { at: now(), text: describeChange(e, next) }] };
          });
          return id;
        }
        const made = makeId('e');
        const entry: Entry = { ...draft, id: made, comments: [], createdAt: now(), history: [{ at: now(), text: 'Added' }] };
        setLedger((l) => addDueRepeats({ ...l, entries: [...l.entries, entry] }, today(), () => makeId('e')));
        return made;
      },
      setEntryDeleted: (id, deleted) =>
        patchEntry(id, (e) => ({
          ...e,
          deletedAt: deleted ? now() : undefined,
          history: [...e.history, { at: now(), text: deleted ? 'Deleted' : 'Restored' }],
        })),
      comment: (id, text) =>
        patchEntry(id, (e) => ({ ...e, comments: [...e.comments, { id: makeId('c'), text: text.trim(), at: now() }] })),
      updateMe: (patch) => setLedger((l) => ({ ...l, me: { ...l.me, ...patch } })),
      replaceAll: (next) => {
        blocked.current = false;
        setProblem(null);
        setLedger(next);
      },
    };
  }, [ledger, ready, problem, patchEntry]);

  return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function useLedger() {
  const store = useContext(Context);
  if (!store) throw new Error('useLedger must be used inside LedgerProvider');
  return store;
}
