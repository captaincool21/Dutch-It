import { describe, expect, it } from '@jest/globals';

import { parseReceiptRows } from '../../src/lib/receipt-parser';
import { answerProblems, compare, draftAnswer, type Answer } from './compare';

const ROWS = ['Paneer Tikka 1 320.00 320.00', 'Dal Makhani 1 280.00 280.00', 'Butter Naan 4 60.00 240.00', 'CGST 2.5% 21.00', 'SGST 2.5% 21.00', 'Grand Total 882.00'];
const RIGHT: Answer = {
  checked: true,
  dishes: [
    { name: 'Paneer Tikka', qty: 1, amount: 320 },
    { name: 'Dal Makhani', qty: 1, amount: 280 },
    { name: 'Butter Naan', qty: 4, amount: 240 },
  ],
  charges: [{ label: 'CGST', amount: 21 }, { label: 'SGST', amount: 21 }],
  total: 882,
};
const score = (rows: string[]) => compare(RIGHT, parseReceiptRows(rows).bill, rows);
const swap = (from: string, to: string) => ROWS.map((r) => r.replace(from, to));

describe('scoring the bill reader', () => {
  it('gives a correctly read bill full marks', () => {
    expect(score(ROWS)).toMatchObject({ dishes: 3, found: 3, amounts: 3, names: 3, quantities: 3, extra: 0, chargesRight: 2, totalRead: true, moneyRight: true, perfect: true, mistakes: [] });
  });

  it('counts one missed dish once, not every dish after it', () => {
    const s = score(ROWS.slice(1));
    expect(s).toMatchObject({ found: 2, amounts: 2, names: 2, moneyRight: false });
    expect(s.mistakes).toEqual([{ cause: 'letters', text: 'missed the dish "Paneer Tikka" ₹320.00' }]);
  });

  it('tells a mix-up from a misread', () => {
    // The line was read perfectly, but taken for something to skip.
    expect(score(swap('Dal Makhani', 'Table')).mistakes).toEqual([{ cause: 'sorting', text: 'missed the dish "Dal Makhani" ₹280.00' }]);
    expect(score(swap('280.00 280.00', '288.00 288.00')).mistakes[0]).toEqual({ cause: 'letters', text: 'Dal Makhani: ₹280.00 read as ₹288.00' });
  });

  it('reports something that is not a dish', () => {
    expect(score([...ROWS, 'Wifi Code 5521'])).toMatchObject({ extra: 1, amounts: 3, moneyRight: false });
  });

  it('a misspelt name or a missed total does not make the money wrong', () => {
    expect(score(swap('Paneer', 'Pancer'))).toMatchObject({ names: 2, moneyRight: true, perfect: false });
    expect(score(ROWS.slice(0, -1))).toMatchObject({ totalRead: false, moneyRight: true, perfect: false });
  });

  it('a wrong total does', () => {
    expect(score(swap('882.00', '832.00'))).toMatchObject({ totalRead: false, moneyRight: false });
  });

  it('copes with nothing being read at all', () => {
    expect(score([])).toMatchObject({ found: 0, amounts: 0, moneyRight: false });
  });
});

describe('answers', () => {
  it('drafts one from what was read, unchecked', () => {
    const draft = draftAnswer(parseReceiptRows(ROWS).bill);
    expect(draft).toMatchObject({ checked: false, dishes: RIGHT.dishes, total: 882 });
  });

  it('catches slips in a typed answer', () => {
    expect(answerProblems(RIGHT)).toEqual([]);
    expect(answerProblems({ ...RIGHT, total: 881.5 })).toEqual([]); // rounded to a rupee
    expect(answerProblems({ ...RIGHT, total: 982 })).toHaveLength(1);
    expect(answerProblems({ ...RIGHT, dishes: [] })).toHaveLength(1);
    expect(answerProblems({ ...RIGHT, dishes: [{ name: 'Dal', qty: 1, amount: '280' as unknown as number }] })).toHaveLength(1);
  });
});
