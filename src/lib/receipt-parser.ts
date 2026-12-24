// Turns the text read from a photo into a Bill using simple rules (no AI).
// It will not be perfect on every bill; the review screen is where people fix
// what it got wrong.

import type { Bill, BillItem, Category, Charge, ChargeScope, Diet } from './types';

export interface OcrRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface OcrLine {
  text: string;
  frame: OcrRect;
  /** The words in the line. Used to measure how tilted the photo is. */
  elements?: { frame: OcrRect }[];
}

const cx = (r: OcrRect) => (r.left + r.right) / 2;
const cy = (r: OcrRect) => (r.top + r.bottom) / 2;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/**
 * How much the text slopes (drop in y per unit of x), measured from the words
 * of each recognised line. A bill photographed at a slight angle slopes, so a
 * price on the right sits higher or lower than its name on the left.
 */
export function estimateSkew(lines: OcrLine[]): number {
  const slopes: number[] = [];
  for (const line of lines) {
    const els = line.elements ?? [];
    if (els.length < 2) continue;
    const first = els[0].frame;
    const last = els[els.length - 1].frame;
    const dx = cx(last) - cx(first);
    if (dx <= (first.bottom - first.top) * 2) continue; // too short to measure
    slopes.push((cy(last) - cy(first)) / dx);
  }
  if (slopes.length < 2) return 0;
  const m = median(slopes);
  return Math.abs(m) < 0.35 ? m : 0;
}

/**
 * Bills are printed in columns ("Paneer Tikka ........ 320.00"), and text
 * recognition often returns the name and the price as separate lines.
 * Put back together everything that sits on the same printed row, allowing
 * for a photo taken at a slight angle.
 */
export function groupIntoRows(lines: OcrLine[]): string[] {
  const usable = lines.filter((l) => l.text.trim() && l.frame.bottom > l.frame.top);
  if (usable.length === 0) return [];

  const skew = estimateSkew(usable);
  // Line boxes get taller when the text is tilted, so measure height on words where we can.
  const wordHeights = usable.flatMap((l) => (l.elements ?? []).map((e) => e.frame.bottom - e.frame.top));
  const lineHeight = median(
    wordHeights.length ? wordHeights : usable.map((l) => l.frame.bottom - l.frame.top),
  );
  // Where the line would sit if the photo were straight.
  const level = (l: OcrLine) => cy(l.frame) - skew * cx(l.frame);

  const sorted = [...usable].sort((a, b) => level(a) - level(b));
  const rows: OcrLine[][] = [];
  for (const line of sorted) {
    const row = rows[rows.length - 1];
    if (row) {
      const rowLevel = row.reduce((s, l) => s + level(l), 0) / row.length;
      if (Math.abs(level(line) - rowLevel) <= lineHeight * 0.6) {
        row.push(line);
        continue;
      }
    }
    rows.push([line]);
  }

  const rowLevel = (row: OcrLine[]) => row.reduce((s, l) => s + level(l), 0) / row.length;
  const text = (row: OcrLine[]) => row.map((l) => l.text).join(' ');
  // A bill seen at an angle can lift the prices off their names. Put a row that is
  // only prices back with the closest row that is only a name.
  const priceOnly = (row: OcrLine[]) => /\d[.,]\d{2}\b/.test(text(row)) && !/[a-z]{2}/i.test(text(row));
  const nameOnly = (row: OcrLine[]) => /[a-z]{3}/i.test(text(row)) && !/\d[.,]\d{2}\b/.test(text(row));
  for (let i = 0; i < rows.length; i++) {
    if (!priceOnly(rows[i])) continue;
    const near = [i - 1, i + 1]
      .filter((k) => rows[k] && nameOnly(rows[k]))
      .map((k) => ({ k, gap: Math.abs(rowLevel(rows[k]) - rowLevel(rows[i])) }))
      .sort((a, b) => a.gap - b.gap)[0];
    if (!near || near.gap > lineHeight * 1.3) continue;
    rows[near.k].push(...rows[i]);
    rows.splice(i, 1);
    i--;
  }

  return rows.map((row) =>
    row
      .sort((a, b) => a.frame.left - b.frame.left)
      .map((l) => l.text.trim())
      .join('  '),
  );
}

// ---------------------------------------------------------------- numbers

const NUMBER_TOKEN = /^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?$/;
const SEPARATOR_TOKEN = /^[x×*@:=\-–|]+$/;

/** Fix common recognition mistakes inside numbers: "24O.0O" -> "240.00", "1 380.00" stays. */
function cleanNumbers(s: string): string {
  return s
    .replace(/(?<=\d)[oO]|[oO](?=[\d.,]\d)/g, '0')
    .replace(/(?<=\d)[lI]|[lI](?=\d)/g, '1')
    .replace(/(\d)\s*[.,]\s*(\d{2})\b(?![.,]\d)/g, '$1.$2');
}

function toNumber(token: string): number {
  return Number(token.replace(/,/g, ''));
}

/** Numbers at the end of a row: "Butter Naan 4 60.00 240.00" -> [4, 60, 240] and the label before them. */
function splitTrailingNumbers(row: string): { label: string; numbers: number[] } {
  const tokens = row.split(/\s+/).filter(Boolean);
  const numbers: number[] = [];
  // Read tokens from the right while they are numbers (or separators like "x", ":", "=").
  // A percentage such as "2.5%" is not a number token, so it stays in the label.
  while (tokens.length > 0 && numbers.length < 3) {
    const token = tokens[tokens.length - 1];
    if (NUMBER_TOKEN.test(token)) {
      numbers.unshift(toNumber(token));
      tokens.pop();
    } else if (SEPARATOR_TOKEN.test(token)) {
      tokens.pop();
    } else {
      break;
    }
  }
  return { label: tokens.join(' ').replace(/[\s:=@\-–|]+$/, '').trim(), numbers };
}

// ---------------------------------------------------------------- keywords

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** True if any of the words/phrases appears as a whole word in the text. */
const has = (text: string, words: string[]) =>
  words.some((w) => new RegExp(`(^|[^a-z])${escape(w)}([^a-z]|$)`, 'i').test(text));

const IGNORE = [
  'table', 'tbl', 'bill no', 'bill#', 'invoice', 'inv', 'kot', 'gstin', 'gst no', 'gst in', 'fssai', 'phone', 'ph',
  'tel', 'mob', 'mobile', 'date', 'time', 'covers', 'pax', 'guest', 'guests', 'server', 'steward', 'cashier',
  'captain', 'order no', 'token', 'pincode', 'thank you', 'visit again',
  'card', 'cash', 'upi', 'paid', 'change', 'tender', 'items', 'total qty', 'qty',
];
/** Printed next to a registration number, never next to a price. Bills misspell FSSAI often. */
const REGISTRATION = ['fssai', 'fssi', 'fssal', 'gstin', 'gst no', 'gst number', 'licence', 'license', 'lic'];
const GRAND_TOTAL = ['grand total', 'grandtotal', 'total payable', 'net amount', 'amount payable', 'net payable', 'bill amount', 'total amount', 'net total', 'total due', 'amount due'];
const SUBTOTAL = ['sub total', 'subtotal', 'sub-total', 'item total', 'food total', 'gross amount', 'gross total', 'taxable amount', 'taxable value'];
const ROUND_OFF = ['round off', 'roundoff', 'round-off', 'rounding', 'rounded off'];
const TAX = ['cgst', 'sgst', 'igst', 'utgst', 'gst', 'vat', 'cess', 'service tax', 'tax', 'sales tax'];
const SERVICE = ['service charge', 'service chg', 'service', 's.c', 'sc', 'staff contribution', 'tip'];
const DISCOUNT = ['discount', 'disc', 'offer', 'promo', 'coupon', 'less'];
/** Shops print "You saved 120" as a boast. It is usually already taken off the prices. */
const SAVED = ['saved', 'savings', 'saving'];
const OTHER_CHARGE = ['packing', 'packaging', 'delivery', 'container', 'convenience fee', 'cover charge', 'handling', 'platform fee'];
const ALCOHOL_TAX = ['vat', 'liquor', 'bar', 'alcohol', 'beverage tax'];

const ALCOHOL = [
  'beer', 'lager', 'ale', 'ipa', 'stout', 'wine', 'whisky', 'whiskey', 'vodka', 'rum', 'gin', 'tequila', 'brandy',
  'scotch', 'bourbon', 'cocktail', 'sangria', 'kingfisher', 'budweiser', 'heineken', 'corona', 'bira', 'old monk',
  'breezer', 'pint', 'pitcher', 'peg', 'champagne', 'prosecco', 'martini', 'margarita', 'sake', 'cider', 'liit',
  'jagermeister', 'jameson', 'johnnie walker', 'black label', 'red label', 'blenders pride', 'smirnoff', 'absolut',
  'bacardi', 'carlsberg', 'tuborg', 'hoegaarden', 'simba', 'white owl', 'sula', 'mead', 'shot', 'shots', 'liqueur',
];
const NOT_ALCOHOL = ['virgin', 'mocktail', 'non alcoholic', 'non-alcoholic', 'alcohol free', 'zero', 'ginger ale', 'root beer'];
const NON_VEG = [
  'non veg', 'non-veg', 'nonveg', 'chicken', 'chk', 'chkn', 'mutton', 'lamb', 'goat', 'fish', 'prawn', 'prawns', 'shrimp', 'crab', 'lobster', 'egg',
  'eggs', 'omelette', 'omelet', 'keema', 'beef', 'pork', 'bacon', 'ham', 'salami', 'sausage', 'pepperoni', 'tuna',
  'salmon', 'murgh', 'murg', 'gosht', 'meat', 'meatball', 'meatballs', 'squid', 'calamari', 'turkey', 'duck', 'surmai',
  'pomfret', 'rawas', 'bhetki', 'kheema', 'nihari', 'haleem', 'paya',
];
const VEG = [
  'veg', 'vegetable', 'paneer', 'dal', 'daal', 'aloo', 'gobi', 'naan', 'roti', 'kulcha', 'paratha', 'rice', 'jeera',
  'mushroom', 'chole', 'rajma', 'palak', 'bhindi', 'soda', 'juice', 'lassi', 'tea', 'chai', 'coffee', 'water',
  'coke', 'pepsi', 'sprite', 'fanta', 'lime', 'mocktail', 'virgin', 'salad', 'fries', 'dosa', 'idli', 'vada',
  'pav bhaji', 'margherita', 'corn', 'tofu', 'falafel', 'hummus', 'ice cream', 'brownie', 'gulab jamun', 'kulfi',
  'raita', 'papad', 'butter naan', 'garlic naan', 'tandoori roti', 'shake', 'milkshake', 'smoothie',
];

/**
 * Licence, phone, invoice and PIN code numbers look like prices but aren't money. They sit after
 * "... No", or are long numbers with no comma or decimal point (nobody orders a dish at 1122633001014).
 */
function isReferenceNumber(row: string, label: string): boolean {
  return (
    has(label, REGISTRATION) ||
    /\b(?:no|num|number)[\s.:#]*$/i.test(label) ||
    /(?:^|\s)\d{6,}[\s:=@\-–|]*$/.test(row)
  );
}

export function guessCategory(name: string): Category {
  if (has(name, NOT_ALCOHOL)) return 'food';
  return has(name, ALCOHOL) ? 'alcohol' : 'food';
}

export function guessDiet(name: string, category: Category): Diet {
  if (has(name, NON_VEG)) return 'nonveg';
  if (category === 'alcohol' || has(name, VEG)) return 'veg';
  return 'unknown';
}

function currencyOf(allText: string): string {
  if (/₹|\bRs\.?|\bINR\b/i.test(allText)) return 'INR';
  if (/€|\bEUR\b/.test(allText)) return 'EUR';
  if (/£|\bGBP\b/.test(allText)) return 'GBP';
  if (/\$|\bUSD\b/.test(allText)) return 'USD';
  return 'INR';
}

// ---------------------------------------------------------------- parser

export interface ParseResult {
  bill: Bill;
  /** Subtotal printed on the bill, if found (minor units). Useful for checks. */
  printedSubtotal?: number;
}

const minor = (n: number) => Math.round(n * 100);

/** Parse recognised text rows (top to bottom) into a bill. */
export function parseReceiptRows(rawRows: string[]): ParseResult {
  const rows = rawRows.map((r) => cleanNumbers(r.replace(/₹|\bRs\.?\s*|\bINR\b/gi, ' ').replace(/\s+/g, ' ').trim()));
  const items: BillItem[] = [];
  const charges: Charge[] = [];
  let grandTotal: number | undefined;
  let plainTotal: number | undefined;
  let printedSubtotal: number | undefined;
  let restaurant = '';
  let seenItem = false;
  // "Qty Particulars Rate Amount": the number before each dish is how many, not a serial number.
  const quantityFirst = rows.some((r) => /^\W*[qo0]ty\b.*\b(particulars?|items?|description|name|dish)\b/i.test(r));
  /** Items whose quantity x rate disagrees with the printed amount: one of them was misread. */
  const savings: { label: string; amount: number }[] = [];
  const doubts: { index: number; amount: number }[] = [];

  rows.forEach((row, index) => {
    if (!row) return;
    const lower = row.toLowerCase();
    const { label, numbers } = splitTrailingNumbers(row);
    const amount = numbers[numbers.length - 1];
    const hasLetters = /[a-z]{2,}/i.test(label);

    // Restaurant name: the first proper line of text near the top.
    if (!restaurant && !seenItem && index < 6 && numbers.length === 0 && hasLetters && !has(lower, IGNORE) && label.length >= 3) {
      restaurant = label.replace(/[^\p{L}\p{N}&'.,() -]/gu, '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/\b0(?=[A-Z]{2})/g, 'O').trim();
      return;
    }

    if (amount === undefined || !hasLetters) return;
    if (isReferenceNumber(row, label)) return;
    const labelLower = label.toLowerCase();

    if (has(labelLower, ROUND_OFF)) return;
    if (has(labelLower, ['qty', 'quantity', 'items', 'no of items'])) return; // "Total Qty: 9"
    if (has(labelLower, SAVED)) {
      savings.push({ label, amount: Math.abs(minor(amount)) });
      return;
    }
    if (has(labelLower, SUBTOTAL)) {
      printedSubtotal = minor(amount);
      return;
    }
    if (has(labelLower, GRAND_TOTAL)) {
      grandTotal = minor(amount);
      return;
    }
    if (/^total\b/i.test(label) && !has(labelLower, DISCOUNT)) {
      // A plain "Total" row; if there are several, the biggest is the amount payable.
      plainTotal = Math.max(plainTotal ?? 0, minor(amount));
      return;
    }

    const id = (prefix: string, list: unknown[]) => `${prefix}${list.length + 1}`;
    if (has(labelLower, DISCOUNT)) {
      charges.push({ id: id('c', charges), label, kind: 'discount', amount: -Math.abs(minor(amount)), appliesTo: 'all' });
      return;
    }
    if (has(labelLower, SERVICE) && !has(labelLower, ['service tax'])) {
      charges.push({ id: id('c', charges), label, kind: 'service', amount: minor(amount), appliesTo: 'all' });
      return;
    }
    if (has(labelLower, TAX)) {
      const appliesTo: ChargeScope = has(labelLower, ALCOHOL_TAX) ? 'alcohol' : has(labelLower, ['cgst', 'sgst', 'igst', 'utgst', 'gst']) ? 'food' : 'all';
      // "CGST 2.5% on 1380.00 34.50": the amount is the last number.
      charges.push({ id: id('c', charges), label: label.replace(/\s+(on|@)\s*$/i, ''), kind: 'tax', amount: minor(amount), appliesTo });
      return;
    }
    if (has(labelLower, OTHER_CHARGE)) {
      charges.push({ id: id('c', charges), label, kind: 'other', amount: minor(amount), appliesTo: 'all' });
      return;
    }
    if (has(labelLower, IGNORE) || amount <= 0) return;

    // An item. Work out the quantity: "4 60.00 240.00" (qty rate amount),
    // "2 360.00" (qty amount) or "2 x Old Monk ... 360.00".
    let quantity = 1;
    let name = label;
    let expected: number | undefined;
    if (numbers.length >= 3) {
      const [q, rate, total] = numbers.slice(-3);
      if (Number.isInteger(q) && q > 0 && Math.abs(q * rate - total) < 1) quantity = q;
      else if (Number.isInteger(q) && q > 0 && q <= 50) expected = minor(q * rate);
    } else if (numbers.length === 2) {
      const [q] = numbers;
      if (Number.isInteger(q) && q > 0 && q <= 50 && q !== amount) quantity = q;
    }
    const lead = name.match(/^(\d{1,2})\s*[x×*]\s*(.+)$/i);
    const front = Number(name.match(/^(\d{1,2})\s+\S/)?.[1] ?? 0);
    if (lead) {
      quantity = Number(lead[1]);
      name = lead[2];
    } else if (front > 0 && numbers.length <= 2) {
      // "4 Butter Naan 60.00 240.00". Without the heading, trust it only if the sum works out.
      const rate = numbers.length === 2 ? numbers[0] : undefined;
      const adds = rate !== undefined && Math.abs(front * rate - amount) < 1;
      if (adds || quantityFirst) quantity = front;
      if (quantityFirst && rate !== undefined && !adds) expected = minor(front * rate);
    }
    // Leading serial numbers ("1 Paneer Tikka") and stray symbols.
    name = name.replace(/^\d{1,3}[.)\s]+/, '').replace(/[.\-_:]{2,}/g, ' ').replace(/\s+/g, ' ').trim();
    if (name.length < 2) return;

    if (expected !== undefined) doubts.push({ index: items.length, amount: expected });
    seenItem = true;
    const category = guessCategory(name);
    items.push({
      id: id('i', items),
      name,
      quantity,
      amount: minor(amount),
      category,
      diet: guessDiet(name, category),
    });
  });

  // If using quantity x rate makes the items add up to the printed subtotal, the amount was the misread one.
  const target = printedSubtotal;
  const sum = items.reduce((t, i) => t + i.amount, 0);
  if (target !== undefined && sum !== target) {
    const fix = doubts.find((d) => sum - items[d.index].amount + d.amount === target);
    if (fix) items[fix.index].amount = fix.amount;
  }

  // Count a "you saved" line, or drop a printed discount, only if that is what makes the total come out.
  const printed = grandTotal ?? plainTotal;
  const gap = [...items, ...charges].reduce((t, x) => t + x.amount, 0) - (printed ?? 0);
  if (printed !== undefined && Math.abs(gap) >= 100) {
    const saved = savings.find((s) => Math.abs(gap - s.amount) < 100);
    const counted = charges.findIndex((c) => c.kind === 'discount' && Math.abs(gap - c.amount) < 100);
    if (saved) charges.push({ id: `c${charges.length + 1}`, label: saved.label, kind: 'discount', amount: -saved.amount, appliesTo: 'all' });
    else if (counted >= 0) charges.splice(counted, 1);
  }

  return {
    bill: {
      restaurant: restaurant || 'Restaurant',
      currency: currencyOf(rawRows.join('\n')),
      items,
      charges,
      printedTotal: printed,
    },
    printedSubtotal,
  };
}

export function parseReceiptLines(lines: OcrLine[]): ParseResult {
  return parseReceiptRows(groupIntoRows(lines));
}
