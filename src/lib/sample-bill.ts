import type { Bill } from './types';

/**
 * A realistic Indian restaurant bill, used for "Try a sample bill" and in tests.
 * GST (CGST + SGST) applies to food; VAT applies to alcohol.
 */
export const SAMPLE_BILL: Bill = {
  restaurant: 'The Copper Pot, Indiranagar',
  currency: 'INR',
  date: '2026-12-09',
  items: [
    { id: 'i1', name: 'Paneer Tikka', quantity: 1, amount: 32000, category: 'food', diet: 'veg' },
    { id: 'i2', name: 'Butter Chicken', quantity: 1, amount: 42000, category: 'food', diet: 'nonveg' },
    { id: 'i3', name: 'Dal Makhani', quantity: 1, amount: 28000, category: 'food', diet: 'veg' },
    { id: 'i4', name: 'Butter Naan', quantity: 4, amount: 24000, category: 'food', diet: 'veg' },
    { id: 'i5', name: 'Kingfisher Beer', quantity: 3, amount: 75000, category: 'alcohol', diet: 'veg' },
    { id: 'i6', name: 'Old Monk Rum (60ml)', quantity: 2, amount: 36000, category: 'alcohol', diet: 'veg' },
    { id: 'i7', name: 'Fresh Lime Soda', quantity: 1, amount: 12000, category: 'food', diet: 'veg' },
  ],
  charges: [
    { id: 'c1', label: 'Service charge 5%', kind: 'service', amount: 12450, appliesTo: 'all' },
    { id: 'c2', label: 'CGST 2.5%', kind: 'tax', amount: 3450, appliesTo: 'food' },
    { id: 'c3', label: 'SGST 2.5%', kind: 'tax', amount: 3450, appliesTo: 'food' },
    { id: 'c4', label: 'VAT on liquor 20%', kind: 'tax', amount: 22200, appliesTo: 'alcohol' },
  ],
  printedTotal: 290600,
};
