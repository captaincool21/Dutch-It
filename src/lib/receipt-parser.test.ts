import { describe, expect, it } from '@jest/globals';

import { groupIntoRows, guessCategory, guessDiet, parseReceiptLines, parseReceiptRows, type OcrLine } from './receipt-parser';
import { billTotal, checkBill } from './split';

// A typical Indian restaurant bill as text recognition would return it, row by row.
const COPPER_POT = `THE COPPER POT
12th Main, Indiranagar, Bengaluru
GSTIN: 29ABCDE1234F1Z5
Bill No: 4521   Table: 12
Date: 09/12/2026  Time: 22:14
Item  Qty  Rate  Amount
Paneer Tikka  1  320.00  320.00
Butter Chicken  1  420.00  420.00
Dal Makhani  1  280.00  280.00
Butter Naan  4  60.00  240.00
Kingfisher Beer 650ml  3  250.00  750.00
Old Monk Rum 60ml  2  180.00  360.00
Fresh Lime Soda  1  120.00  120.00
Total Qty: 13
Sub Total  2,490.00
Service Charge 5%  124.50
CGST @ 2.5%  34.50
SGST @ 2.5%  34.50
VAT on Liquor @ 20%  222.00
Round Off  0.50
Grand Total  ₹ 2,906.00
Thank you! Visit again`.split('\n');

describe('parseReceiptRows on a typical bill', () => {
  const { bill, printedSubtotal } = parseReceiptRows(COPPER_POT);

  it('finds the restaurant name', () => {
    expect(bill.restaurant).toBe('THE COPPER POT');
  });

  it('finds every item with its line total and quantity', () => {
    expect(bill.items.map((i) => [i.name, i.quantity, i.amount])).toEqual([
      ['Paneer Tikka', 1, 32000],
      ['Butter Chicken', 1, 42000],
      ['Dal Makhani', 1, 28000],
      ['Butter Naan', 4, 24000],
      ['Kingfisher Beer 650ml', 3, 75000],
      ['Old Monk Rum 60ml', 2, 36000],
      ['Fresh Lime Soda', 1, 12000],
    ]);
  });

  it('tags alcohol and non-veg', () => {
    const byName = Object.fromEntries(bill.items.map((i) => [i.name, i]));
    expect(byName['Kingfisher Beer 650ml'].category).toBe('alcohol');
    expect(byName['Old Monk Rum 60ml'].category).toBe('alcohol');
    expect(byName['Butter Chicken'].diet).toBe('nonveg');
    expect(byName['Paneer Tikka'].diet).toBe('veg');
    expect(byName['Fresh Lime Soda'].category).toBe('food');
  });

  it('reads taxes and what they apply to', () => {
    expect(bill.charges.map((c) => [c.kind, c.amount, c.appliesTo])).toEqual([
      ['service', 12450, 'all'],
      ['tax', 3450, 'food'],
      ['tax', 3450, 'food'],
      ['tax', 22200, 'alcohol'],
    ]);
  });

  it('reads the totals, ignores round off, and the bill checks out', () => {
    expect(printedSubtotal).toBe(249000);
    expect(bill.printedTotal).toBe(290600);
    expect(bill.currency).toBe('INR');
    expect(billTotal(bill)).toBe(290550);
    expect(checkBill(bill)).toEqual([]);
  });
});

describe('row grouping', () => {
  const at = (text: string, left: number, top: number): OcrLine => ({
    text,
    frame: { left, top, right: left + text.length * 10, bottom: top + 20 },
  });

  it('joins names and prices that were recognised as separate columns', () => {
    // Text recognition returns the whole name column first, then the price column.
    const lines = [
      at('Masala Dosa', 10, 100),
      at('Filter Coffee', 10, 130),
      at('Grand Total', 10, 160),
      at('140.00', 300, 102),
      at('60.00', 300, 129),
      at('200.00', 300, 161),
    ];
    expect(groupIntoRows(lines)).toEqual(['Masala Dosa  140.00', 'Filter Coffee  60.00', 'Grand Total  200.00']);

    const { bill } = parseReceiptLines(lines);
    expect(bill.items.map((i) => i.amount)).toEqual([14000, 6000]);
    expect(bill.printedTotal).toBe(20000);
  });
});

describe('messy input', () => {
  it('fixes letter O read in place of zero', () => {
    const { bill } = parseReceiptRows(['Veg Biryani  24O.0O']);
    expect(bill.items[0].amount).toBe(24000);
  });

  it('handles "2 x" quantities and discounts', () => {
    const { bill } = parseReceiptRows(['Cafe Mocha', '2 x Cappuccino  300.00', 'Discount 10%  30.00', 'Total  270.00']);
    expect(bill.items).toHaveLength(1);
    expect(bill.items[0]).toMatchObject({ name: 'Cappuccino', quantity: 2, amount: 30000 });
    expect(bill.charges[0]).toMatchObject({ kind: 'discount', amount: -3000 });
    expect(bill.printedTotal).toBe(27000);
  });

  it('does not mistake mocktails or ginger ale for alcohol', () => {
    expect(guessCategory('Virgin Mojito')).toBe('food');
    expect(guessCategory('Ginger Ale')).toBe('food');
    expect(guessCategory('Classic Mojito Cocktail')).toBe('alcohol');
  });

  it('spots non-veg dishes and leaves unclear ones unknown', () => {
    expect(guessDiet('Chicken Biryani', 'food')).toBe('nonveg');
    expect(guessDiet('Egg Fried Rice', 'food')).toBe('nonveg');
    expect(guessDiet('Non Veg Platter', 'food')).toBe('nonveg');
    expect(guessDiet('Hakka Noodles', 'food')).toBe('unknown');
  });

  it('keeps dishes whose names contain words like "pan"', () => {
    const { bill } = parseReceiptRows(['Pan Fried Noodles  260.00']);
    expect(bill.items[0]?.name).toBe('Pan Fried Noodles');
  });
});
