import { useState } from 'react';

import { Field } from '@/components/kit';

/** A text field for an amount in major units (e.g. 320.50) that reports minor units (32050). */
export function MoneyInput({
  value,
  onChange,
  label,
  allowNegative,
}: {
  value: number | undefined;
  onChange: (minor: number | undefined) => void;
  label?: string;
  allowNegative?: boolean;
}) {
  const toText = (v: number | undefined) => (v === undefined ? '' : (v / 100).toFixed(2).replace(/\.00$/, ''));
  const [text, setText] = useState(toText(value));
  const [lastValue, setLastValue] = useState(value);

  // Keep in sync when the value changes from outside (e.g. a new bill),
  // without clobbering what the user is typing ("12." stays "12.").
  if (value !== lastValue) {
    setLastValue(value);
    const typed = text.trim() === '' ? undefined : Math.round(Number(text.replace(',', '.')) * 100);
    if (typed !== value) setText(toText(value));
  }

  return (
    <Field
      label={label}
      value={text}
      keyboardType={allowNegative ? 'numbers-and-punctuation' : 'decimal-pad'}
      inputMode="decimal"
      style={{ minWidth: 90 }}
      onChangeText={(t) => {
        setText(t);
        if (t.trim() === '') return onChange(undefined);
        const n = Number(t.replace(',', '.'));
        if (Number.isFinite(n) && (allowNegative || n >= 0)) onChange(Math.round(n * 100));
      }}
    />
  );
}
