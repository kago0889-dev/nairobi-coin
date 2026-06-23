import { createHmac, timingSafeEqual, randomBytes } from "crypto";

export const PAYSTACK_BASE = "https://api.paystack.co";

export function paystackKey(): string | null {
  return process.env.PAYSTACK_SECRET_KEY || null;
}

export function newReference(): string {
  return "NCFX_" + Date.now().toString(36) + "_" + randomBytes(6).toString("hex");
}

/** Verify the X-Paystack-Signature header (HMAC-SHA512 of the raw body with the secret key). */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const key = paystackKey();
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type InitResult =
  | { ok: true; authorizationUrl: string; reference: string; accessCode: string }
  | { ok: false; error: string };

/** Initialize a Paystack transaction. Amount is in the major currency unit (will be converted to subunits). */
export async function initializeTransaction(params: {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl?: string;
  channels?: string[];
}): Promise<InitResult> {
  const key = paystackKey();
  if (!key) return { ok: false, error: "Paystack is not configured (missing PAYSTACK_SECRET_KEY)." };
  try {
    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: params.email,
        amount: Math.round(params.amount * 100), // kobo/cents
        currency: params.currency,
        reference: params.reference,
        callback_url: params.callbackUrl,
        channels: params.channels,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!res.ok || !data.status) return { ok: false, error: data.message || "Initialization failed" };
    return { ok: true, authorizationUrl: data.data.authorization_url, reference: data.data.reference, accessCode: data.data.access_code };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

export type VerifyResult =
  | { ok: true; status: string; amount: number; currency: string; reference: string; paidAt: string | null; channel: string }
  | { ok: false; error: string };

/** Server-side verification — the ONLY source of truth before crediting. */
export async function verifyTransaction(reference: string): Promise<VerifyResult> {
  const key = paystackKey();
  if (!key) return { ok: false, error: "Paystack is not configured." };
  try {
    const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!res.ok || !data.status) return { ok: false, error: data.message || "Verification failed" };
    const d = data.data;
    return {
      ok: true,
      status: d.status, // "success" | "failed" | "abandoned"
      amount: d.amount / 100, // back to major unit
      currency: d.currency,
      reference: d.reference,
      paidAt: d.paid_at ?? null,
      channel: d.channel ?? "",
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}
