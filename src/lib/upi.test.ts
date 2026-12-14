import { describe, expect, it } from '@jest/globals';

import { isValidUpiId, reminderMessage, upiPayLink } from './upi';

describe('UPI IDs', () => {
  it.each(['meera@okaxis', '9876543210@ybl', 'asha.rao-1@oksbi', 'a_b@paytm'])('accepts %s', (id) => {
    expect(isValidUpiId(id)).toBe(true);
  });
  it.each(['', 'meera', '@okaxis', 'meera@', 'me era@okaxis', 'meera@1bank'])('rejects "%s"', (id) => {
    expect(isValidUpiId(id)).toBe(false);
  });
});

describe('upiPayLink', () => {
  it('fills in payee, amount in rupees and a note', () => {
    expect(upiPayLink({ upiId: 'meera@okaxis', payeeName: 'Meera Iyer', amount: 58312, note: 'Oye Kake' })).toBe(
      'upi://pay?pa=meera@okaxis&pn=Meera%20Iyer&am=583.12&cu=INR&tn=Oye%20Kake',
    );
  });
  it('always uses two decimals', () => {
    expect(upiPayLink({ upiId: 'x@ybl', payeeName: 'X', amount: 50000 })).toBe('upi://pay?pa=x@ybl&pn=X&am=500.00&cu=INR');
  });
});

describe('reminderMessage', () => {
  it('names the place, amount, payer and UPI ID', () => {
    const m = reminderMessage({ to: 'Asha', amount: '₹1,045.92', place: 'Oye Kake', payerName: 'Meera', upiId: 'meera@okaxis' });
    expect(m).toContain('Hi Asha!');
    expect(m).toContain('*₹1,045.92*');
    expect(m).toContain('send it to Meera');
    expect(m).toContain('UPI: meera@okaxis');
  });
});
