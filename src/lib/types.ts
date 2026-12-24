// Core data model for Dutch It.
// All money values are stored in minor units (paise / cents) as integers,
// so splitting never produces floating-point drift.

export type Category = 'food' | 'alcohol' | 'other';
export type Diet = 'veg' | 'nonveg' | 'unknown';

export interface BillItem {
  id: string;
  name: string;
  quantity: number;
  /** Line total in minor units (quantity x unit price, as printed). */
  amount: number;
  category: Category;
  diet: Diet;
}

/** Which items a charge is calculated on. */
export type ChargeScope = 'all' | 'food' | 'alcohol';

export interface Charge {
  id: string;
  /** As printed, e.g. "CGST 2.5%", "VAT on liquor", "Service charge". */
  label: string;
  kind: 'tax' | 'service' | 'discount' | 'other';
  /** Minor units. Discounts are negative. */
  amount: number;
  appliesTo: ChargeScope;
}

/** Money off while paying (card offer, coupon, app discount), not printed on the bill itself. */
export interface Offer {
  /** off: an amount off. percent: a percentage off. paid: what was paid in the end. */
  mode: 'off' | 'percent' | 'paid';
  /** Minor units; for percent, hundredths of a percent (10% = 1000). */
  value: number;
  appliesTo: ChargeScope;
}

export interface Bill {
  restaurant: string;
  currency: string;
  date?: string;
  items: BillItem[];
  charges: Charge[];
  /** Grand total as printed on the bill (minor units), if it could be read. */
  printedTotal?: number;
  offer?: Offer | null;
}

export interface Person {
  id: string;
  name: string;
  noAlcohol: boolean;
  vegOnly: boolean;
  /** Being treated (a birthday, a farewell): the others cover this person's share equally. */
  treated?: boolean;
}

/** itemId -> personId -> weight (1 = an equal share; 2 = double share, etc). */
export type Shares = Record<string, Record<string, number>>;

export interface PersonLine {
  label: string;
  amount: number;
}

export interface PersonResult {
  personId: string;
  items: PersonLine[];
  charges: PersonLine[];
  itemsSubtotal: number;
  chargesTotal: number;
  /** Their part of the discount (negative). Already counted in the charges. */
  offer: number;
  /** Treats: covering someone's share (positive) or being covered (negative). */
  adjustments: PersonLine[];
  total: number;
}

export interface SplitResult {
  people: PersonResult[];
  /** Items nobody has claimed yet. */
  unassignedItemIds: string[];
  /** Sum of all person totals; equals bill total once everything is assigned. */
  allocatedTotal: number;
  billTotal: number;
  warnings: string[];
}
