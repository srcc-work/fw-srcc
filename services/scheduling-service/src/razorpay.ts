import { createHmac, timingSafeEqual } from 'crypto';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

function authHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error('Razorpay is not configured (RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET missing).');
  return 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
}

export interface CreatePaymentLinkParams {
  amountRupees: number;
  description: string;
  referenceId: string;
  callbackUrl: string;
  customer: { name: string; email: string; contact?: string };
  notes?: Record<string, string>;
}

export interface RazorpayPaymentLink {
  id: string;
  short_url: string;
  reference_id: string;
  status: string;
}

// Payment Links (not the embedded Checkout.js widget) - a hosted Razorpay page the
// student is redirected to, which itself redirects back to callbackUrl once the
// payment resolves. Matches a straightforward "send the frontend a link, frontend
// takes the user there, frontend loads until it comes back" flow with no client-side
// Razorpay SDK needed at all.
export async function createPaymentLink(params: CreatePaymentLinkParams): Promise<RazorpayPaymentLink> {
  const res = await fetch(`${RAZORPAY_API_BASE}/payment_links`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify({
      amount: Math.round(params.amountRupees * 100), // paise
      currency: 'INR',
      accept_partial: false,
      description: params.description,
      reference_id: params.referenceId,
      customer: params.customer,
      notify: { sms: false, email: true },
      reminder_enable: true,
      notes: params.notes || {},
      callback_url: params.callbackUrl,
      callback_method: 'get',
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || `Razorpay payment link creation failed (${res.status}).`);
  }
  return data;
}

// Razorpay's documented formula for Payment Link callback verification - distinct
// from the order/checkout signature formula (that one hashes order_id|payment_id).
// Kept only for verifying any in-flight sessions created before the Checkout.js
// switch below - new checkouts use createOrder/verifyOrderPaymentSignature instead.
export function verifyPaymentLinkSignature(params: {
  paymentLinkId: string;
  paymentLinkReferenceId: string;
  paymentLinkStatus: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) throw new Error('Razorpay is not configured (RAZORPAY_KEY_SECRET missing).');
  const payload = `${params.paymentLinkId}|${params.paymentLinkReferenceId}|${params.paymentLinkStatus}|${params.paymentId}`;
  const expected = createHmac('sha256', keySecret).update(payload).digest('hex');
  return expected === params.signature;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
  notes?: Record<string, string>;
}

export type OrderPurpose = 'inst' | 'payoff' | 'regfee' | 'counsel';

/** Razorpay rejects receipts over 40 characters, so a prefix plus a full uuid
 * does not fit. The receipt is only a short unique label; the full reference
 * travels in `notes.ref`, which is what isOrderFor() checks. */
export async function createOrderFor(purpose: OrderPurpose, refId: string, amountRupees: number): Promise<RazorpayOrder> {
  const receipt = `${purpose}-${refId.replace(/-/g, '').slice(0, 12)}-${Date.now().toString(36)}`;
  return createOrder({ amountRupees, receipt, notes: { ref: `${purpose}:${refId}` } });
}

async function fetchOrder(orderId: string): Promise<RazorpayOrder | null> {
  const res = await fetch(`${RAZORPAY_API_BASE}/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: authHeader() } });
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Could not confirm this payment with Razorpay (${res.status}). Please try again.`);
  return res.json();
}

/** A valid checkout signature only proves that SOME order was paid. Without
 * this check, one genuine payment could be replayed to settle any other due.
 * The stored order id is the fast path; the student may also have completed an
 * order from an earlier click, which is looked up and matched on its own ref. */
export async function isOrderFor(params: {
  orderId: string; storedOrderId: string | null; purpose: OrderPurpose; refId: string; amountRupees: number;
}): Promise<boolean> {
  if (params.storedOrderId && params.orderId === params.storedOrderId) return true;
  const order = await fetchOrder(params.orderId);
  return !!order && order.notes?.ref === `${params.purpose}:${params.refId}` && order.amount >= Math.round(params.amountRupees * 100);
}

// Orders API - backs Checkout.js's embedded in-page modal (as opposed to Payment
// Links' hosted redirect page). The frontend opens the modal client-side against
// this order's id; the student never navigates away from course-selection at all.
export async function createOrder(params: { amountRupees: number; receipt: string; notes?: Record<string, string> }): Promise<RazorpayOrder> {
  const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify({
      amount: Math.round(params.amountRupees * 100), // paise
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes || {},
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || `Razorpay order creation failed (${res.status}).`);
  }
  return data;
}

// Checkout.js's own documented formula, distinct from the Payment Link one above:
// hmac_sha256(order_id + "|" + payment_id, key_secret).
export function verifyOrderPaymentSignature(params: { orderId: string; paymentId: string; signature: string }): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) throw new Error('Razorpay is not configured (RAZORPAY_KEY_SECRET missing).');
  const payload = `${params.orderId}|${params.paymentId}`;
  const expected = Buffer.from(createHmac('sha256', keySecret).update(payload).digest('hex'));
  const given = Buffer.from(String(params.signature));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// We only ever persist razorpayOrderId/razorpayPaymentId locally (see
// schema.ts) - everything else (payment method, bank/UPI/card, fees, the
// contact info Razorpay collected) lives only on Razorpay's side. Fetched
// live, on demand, for the admin payment-detail view rather than mirrored
// into our own DB.
export interface RazorpayPaymentDetails {
  id: string;
  status: string;
  method: string | null;
  amount: number;
  amountRefunded: number;
  captured: boolean;
  email: string | null;
  contact: string | null;
  fee: number | null;
  tax: number | null;
  createdAt: string;
  bank: string | null;
  wallet: string | null;
  vpa: string | null;
  card: { last4: string; network: string; type: string; issuer: string | null } | null;
  errorCode: string | null;
  errorDescription: string | null;
}

export async function fetchPaymentDetails(paymentId: string): Promise<RazorpayPaymentDetails> {
  const res = await fetch(`${RAZORPAY_API_BASE}/payments/${paymentId}`, {
    headers: { Authorization: authHeader() },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || `Failed to fetch payment details from Razorpay (${res.status}).`);
  }
  return {
    id: data.id,
    status: data.status,
    method: data.method || null,
    amount: (data.amount || 0) / 100,
    amountRefunded: (data.amount_refunded || 0) / 100,
    captured: !!data.captured,
    email: data.email || null,
    contact: data.contact || null,
    fee: data.fee != null ? data.fee / 100 : null,
    tax: data.tax != null ? data.tax / 100 : null,
    createdAt: new Date((data.created_at || 0) * 1000).toISOString(),
    bank: data.bank || null,
    wallet: data.wallet || null,
    vpa: data.vpa || null,
    card: data.card ? { last4: data.card.last4, network: data.card.network, type: data.card.type, issuer: data.card.issuer || null } : null,
    errorCode: data.error_code || null,
    errorDescription: data.error_description || null,
  };
}

// Razorpay payments don't carry an explicit test/live flag - it's implied by
// which API key created them. Since a given deployment only ever runs one
// key, checking the configured key's own prefix tells us the mode any
// payment fetched here was actually made in.
export function isTestModeConfigured(): boolean {
  return (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_');
}
