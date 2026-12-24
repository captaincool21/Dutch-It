import { router } from 'expo-router';

import { Card, Divider, IconBadge, ListRow, T, type IconName } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';
import { ME, type Entry, type ExpenseCategory, type GroupKind } from '@/lib/ledger';
import { formatMoney } from '@/lib/split';
import { useLedger } from '@/state/ledger';
import { Fragment } from 'react';

const CATEGORY_ICONS: Partial<Record<ExpenseCategory, IconName>> = { Rent: 'home', Gifts: 'gift', Fun: 'drink', Other: 'receipt' };
export const entryIcon = (e: Entry): IconName => (e.kind === 'payment' ? 'cash' : (CATEGORY_ICONS[e.category] ?? 'receipt'));

export const GROUP_KINDS: { value: GroupKind; label: string }[] = [
  { value: 'friends', label: 'Friends' },
  { value: 'trip', label: 'Trip' },
  { value: 'home', label: 'Home / hostel' },
  { value: 'office', label: 'Office' },
  { value: 'couple', label: 'Couple' },
  { value: 'other', label: 'Other' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function niceDate(date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${y === new Date().getFullYear() ? '' : ` ${y}`}`;
}

/** "gets back ₹200", "owes ₹50", in the matching colour. */
export function Balance({ amount, currency, you }: { amount: number; currency: string; you?: boolean }) {
  const theme = useTheme();
  if (amount === 0) return <T variant="small" muted>Settled</T>;
  const words = amount > 0 ? (you ? 'you get' : 'gets') : you ? 'you owe' : 'owes';
  return (
    <T variant="small" style={{ color: amount > 0 ? theme.success : theme.danger, fontWeight: '700', textAlign: 'right' }}>
      {words} {formatMoney(Math.abs(amount), currency)}
    </T>
  );
}

export function EntryList({ entries, showGroup }: { entries: Entry[]; showGroup?: boolean }) {
  const { ledger, name } = useLedger();
  if (entries.length === 0) {
    return (
      <Card>
        <T muted style={{ textAlign: 'center' }}>
          Nothing here yet.
        </T>
      </Card>
    );
  }
  return (
    <Card style={{ paddingVertical: 4, gap: 0 }}>
      {entries.map((e, i) => {
        const payers = Object.keys(e.paid);
        const who = payers.length === 1 ? name(payers[0]) : `${payers.length} people`;
        const group = showGroup ? ledger.groups.find((g) => g.id === e.groupId)?.name : undefined;
        const text =
          e.kind === 'payment'
            ? `${who} paid ${ME in e.owed ? 'you' : name(Object.keys(e.owed)[0])}`
            : `${who} paid ${formatMoney(e.amount, e.currency)}`;
        const mine = (e.paid[ME] ?? 0) - (e.owed[ME] ?? 0);
        const involved = ME in e.paid || ME in e.owed;
        return (
          <Fragment key={e.id}>
            {i > 0 ? <Divider /> : null}
            <ListRow
              leading={<IconBadge name={entryIcon(e)} />}
              title={e.description}
              subtitle={[niceDate(e.date), text, group, e.repeat ? `repeats ${e.repeat.every}` : ''].filter(Boolean).join(' · ')}
              right={
                e.kind === 'payment' ? (
                  <T variant="small">{formatMoney(e.amount, e.currency)}</T>
                ) : involved ? (
                  <Balance amount={mine} currency={e.currency} you />
                ) : (
                  <T variant="small" muted>
                    not involved
                  </T>
                )
              }
              onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })}
            />
          </Fragment>
        );
      })}
    </Card>
  );
}
