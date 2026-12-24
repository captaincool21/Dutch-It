/** Razorpay sends the browser here after paying; hand back to the app, which then checks the payment itself. */
export function GET() {
  return new Response(null, { status: 302, headers: { Location: 'dutchit://settle' } });
}
