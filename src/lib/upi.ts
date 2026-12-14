// UPI helpers: India's instant payments. A upi://pay link opens the person's
// UPI app (Google Pay, PhonePe, Paytm, BHIM...) with the payee and amount filled in.

/** name@bank, e.g. "meera@okaxis", "9876543210@ybl". */
const UPI_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export function isValidUpiId(id: string): boolean {
  return UPI_ID.test(id.trim());
}

/**
 * A payment link for `amount` minor units (paise) to `upiId`.
 * Some UPI apps refuse links to personal UPI IDs for safety; the share
 * message always includes the UPI ID and amount, so people can pay by hand.
 */
export function upiPayLink({
  upiId,
  payeeName,
  amount,
  note,
}: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}): string {
  const params: [string, string][] = [
    ['pa', upiId.trim()],
    ['pn', payeeName.trim().slice(0, 50)],
    ['am', (amount / 100).toFixed(2)],
    ['cu', 'INR'],
  ];
  if (note) params.push(['tn', note.trim().slice(0, 50)]);
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, '@')}`).join('&');
  return `upi://pay?${query}`;
}

/** A short, WhatsApp-friendly reminder for one person. */
export function reminderMessage({
  to,
  amount,
  place,
  payerName,
  upiId,
}: {
  to: string;
  amount: string;
  place: string;
  payerName: string;
  upiId?: string;
}): string {
  const where = place.trim() || 'the bill';
  const how = upiId ? `\nUPI: ${upiId}` : '';
  return `Hi ${to}! Your share for ${where} is *${amount}*. Please send it to ${payerName}.${how}\n\nSplit with Dutch It`;
}
