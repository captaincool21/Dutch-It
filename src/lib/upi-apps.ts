import { Platform } from 'react-native';

import { upiPayLink } from './upi';

export type UpiApp = 'any' | 'gpay' | 'phonepe' | 'paytm';

export const UPI_APPS: { id: UpiApp; name: string }[] = [
  { id: 'gpay', name: 'Google Pay' },
  { id: 'phonepe', name: 'PhonePe' },
  { id: 'paytm', name: 'Paytm' },
  { id: 'any', name: 'Any UPI app' },
];

/** The same payment link, addressed to one app so it opens without a chooser. */
export function upiLinkFor(app: UpiApp, details: Parameters<typeof upiPayLink>[0]): string {
  const link = upiPayLink(details);
  const query = link.slice(link.indexOf('?'));
  const ios = Platform.OS === 'ios';
  switch (app) {
    case 'gpay':
      return `${ios ? 'gpay' : 'tez'}://upi/pay${query}`;
    case 'phonepe':
      return `phonepe://pay${query}`;
    case 'paytm':
      return `paytmmp://${ios ? 'upi/' : ''}pay${query}`;
    case 'any':
      return link;
  }
}
