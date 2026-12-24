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

describe('tilted photos', () => {
  // Lay text out like a printed bill: one piece of text per column, each word with its own box.
  // Then rotate the whole page, as when the phone is held at a slight angle.
  const CHAR_W = 10;
  const LINE_H = 16;
  function piece(text: string, col: number, row: number, angleDeg: number): OcrLine {
    const rad = (angleDeg * Math.PI) / 180;
    const rot = (x: number, y: number) => ({
      x: x * Math.cos(rad) - y * Math.sin(rad),
      y: x * Math.sin(rad) + y * Math.cos(rad),
    });
    const box = (x0: number, x1: number) => {
      const y0 = row * LINE_H * 1.4;
      const y1 = y0 + LINE_H;
      const pts = [rot(x0, y0), rot(x1, y0), rot(x0, y1), rot(x1, y1)];
      return {
        left: Math.min(...pts.map((p) => p.x)),
        right: Math.max(...pts.map((p) => p.x)),
        top: Math.min(...pts.map((p) => p.y)),
        bottom: Math.max(...pts.map((p) => p.y)),
      };
    };
    const x0 = col * CHAR_W;
    const elements: { frame: ReturnType<typeof box> }[] = [];
    let x = x0;
    for (const word of text.split(' ')) {
      elements.push({ frame: box(x, x + word.length * CHAR_W) });
      x += (word.length + 1) * CHAR_W;
    }
    return { text, frame: box(x0, x0 + text.length * CHAR_W), elements };
  }

  const ITEMS: [string, string, string][] = [
    ['1 TAMATAR DA SHORBA', '389.00', '389.00'],
    ['1 MISSI ROTI.', '85.00', '85.00'],
    ['1 DAL MAKHANI', '489.00', '489.00'],
    ['1 PANEER KADAI..', '579.00', '579.00'],
    ['1 AMRITSARI MASALA PAPAD', '125.00', '125.00'],
    ['1 MASALA THUMS UP', '165.00', '165.00'],
    ['1 JEERA RICE', '289.00', '289.00'],
  ];

  function bill(angle: number): OcrLine[] {
    const lines: OcrLine[] = [
      piece('OYE KAKE - Eco World', 8, 0, angle),
      piece('RAP HOSPITALITY LLP', 9, 1, angle),
      piece('Qty Particulars', 0, 3, angle),
      piece('Rate', 30, 3, angle),
      piece('Amount', 38, 3, angle),
    ];
    ITEMS.forEach(([name, rate, amount], i) => {
      lines.push(piece(name, 0, 4 + i, angle), piece(rate, 30, 4 + i, angle), piece(amount, 38, 4 + i, angle));
    });
    lines.push(piece('Total Items: 7', 0, 12, angle), piece('Total Qty: 7', 26, 12, angle));
    return lines;
  }

  it.each([0, 3, -3, 5, -6])('reads every item when the photo is tilted %d degrees', (angle) => {
    const { bill: b } = parseReceiptLines(bill(angle));
    expect(b.restaurant).toBe('OYE KAKE - Eco World');
    expect(b.items.map((i) => [i.name, i.amount])).toEqual([
      ['TAMATAR DA SHORBA', 38900],
      ['MISSI ROTI.', 8500],
      ['DAL MAKHANI', 48900],
      ['PANEER KADAI', 57900],
      ['AMRITSARI MASALA PAPAD', 12500],
      ['MASALA THUMS UP', 16500],
      ['JEERA RICE', 28900],
    ]);
  });
});

describe('numbers on a bill that are not money', () => {
  // A real bill, exactly as our reader returned it from the photo.
  const OYE_KAKE = `0YE KAKE - Eco world
RAP HOSPITALITY LLP
Unit No.9 Ground Floor The Bay Campus 8A
.coworld Bellandur Bangalore Karnataka-56o1o3
.  Mob: 9036517536/ 9036517537
ir No 6642  Date  06/12/26
Cashier: Baharuddin  Ord By: Baharuddin
Qty Particulars  Rate Amount
1 TAMATAR DA SHORBA  389.00 389.00
1 MISSI ROTI.  85.00  85.00
1 DAL MAKHANI  489.00 489.00
1 PANEER KADAI  579.00 579.00
1 AMRITSARI MASALA  )AD  125.00 125.00
1 MASALA THUMS UP  165.00 165.00
1 JEERA RICE  289.00 289.00
Total Items: 7  Total Qty: 7
Sub Total: 2121.00
CGST 2.5%  53.06
SGST 2.W'  53.06
Rounding mY  -0.12
PAX: 2
Gst No :  #FRO2LOJVZ2
Fssi No 1122633001014
Thank You .`.split('\n');

  it('leaves the licence number out, so the dishes add up to the printed subtotal', () => {
    const { bill, printedSubtotal } = parseReceiptRows(OYE_KAKE);
    expect(bill.items).toHaveLength(7);
    expect(bill.items.reduce((sum, i) => sum + i.amount, 0)).toBe(printedSubtotal);
    expect(bill.charges.map((c) => c.amount)).toEqual([5306, 5306]);
  });

  it.each([
    'FSSAI Lic 11226330010741',
    'F55Al 11226330010741',
    'lnv No. 6642',
    'Order Number: 118',
    'GST No 29ABEFR0270J1Z 2',
    'Call us 9036517536',
    'Bangalore Karnataka 560103',
  ])('ignores "%s"', (row) => {
    const { bill } = parseReceiptRows(['Paneer Tikka 1 320.00 320.00', row]);
    expect(bill.items.map((i) => i.name)).toEqual(['Paneer Tikka']);
    expect(bill.charges).toEqual([]);
  });

  it('still reads large amounts and rows with an HSN code', () => {
    const { bill } = parseReceiptRows(['Party Platter 1 1,25,000.00', 'Banquet Hall 150000.00', 'Dal Makhani 996331 1 280.00']);
    expect(bill.items.map((i) => i.amount)).toEqual([12500000, 15000000, 28000]);
  });
});

describe('quantity printed before the dish', () => {
  const read = (...rows: string[]) => parseReceiptRows(rows).bill.items.map((i) => [i.name, i.quantity, i.amount]);

  it('is used when quantity x rate gives the amount', () => {
    expect(read('4 BUTTER NAAN 60.00 240.00', '4 TANDOORI ROTI 15.00 60.00')).toEqual([
      ['BUTTER NAAN', 4, 24000],
      ['TANDOORI ROTI', 4, 6000],
    ]);
  });

  it('is used when the heading says so, even with no rate', () => {
    expect(read('Qty Particulars Amount', '2 PANEER TIKKA 640.00', '1 7 UP 40.00')).toEqual([
      ['PANEER TIKKA', 2, 64000],
      ['7 UP', 1, 4000],
    ]);
  });

  it('does not take a serial number for a quantity', () => {
    expect(read('Sr Item Qty Rate Amount', '3 Paneer Tikka 320.00 320.00', '4 Dal Makhani 280.00', '5 Butter Naan 2 60.00 120.00', '6 Jeera Rice 2 360.00')).toEqual([
      ['Paneer Tikka', 1, 32000],
      ['Dal Makhani', 1, 28000],
      ['Butter Naan', 2, 12000],
      ['Jeera Rice', 2, 36000],
    ]);
  });

  it('helps correct a misread amount', () => {
    expect(read('Qty Particulars Rate Amount', '4 BUTTER NAAN 60.00 248.00', '1 DAL 280.00 280.00', 'Sub Total 520.00')[0]).toEqual(['BUTTER NAAN', 4, 24000]);
  });
});

describe('discounts printed on shop bills', () => {
  const read = (...rows: string[]) => parseReceiptRows(rows).bill;
  const VEG = ['Tomato 1kg 40.00', 'Onion 2kg 60.00', 'Paneer 200g 100.00'];

  it('takes a printed discount off', () => {
    const bill = read(...VEG, 'Coupon Discount 50.00', 'Handling charge 5.00', 'Grand Total 155.00');
    expect(bill.items).toHaveLength(3);
    expect(bill.charges.map((c) => [c.kind, c.amount])).toEqual([['discount', -5000], ['other', 500]]);
    expect(checkBill(bill)).toEqual([]);
  });

  it('does not count a "you saved" line that is already in the prices', () => {
    const bill = read(...VEG, 'Grand Total 200.00', 'You saved 35.00');
    expect(bill.items).toHaveLength(3);
    expect(bill.charges).toEqual([]);
    expect(read(...VEG, 'Discount 35.00', 'Grand Total 200.00').charges).toEqual([]);
  });

  it('counts it when the total needs it', () => {
    const bill = read(...VEG, 'Total savings 35.00', 'Grand Total 165.00');
    expect(billTotal(bill)).toBe(16500);
    expect(billTotal(read(...VEG, 'Total Discount 35.00', 'Grand Total 165.00'))).toBe(16500);
  });
});
