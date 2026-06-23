import { db } from "@/db";
import { payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { enforce } from "@/lib/rate-limit";
import { parseJson, num, oneOf, ValidationError } from "@/lib/validate";
import { initializeTransaction, newReference, paystackKey } from "@/lib/paystack";
import { log } from "@/lib/logger";

// Fiat deposits credit USDT 1:1 against the USD-equivalent amount.
export async function POST(req: Request) {
  const limited = enforce(req, "pay-init", 10, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const amount = num(body.amount, "Amount", { min: 1, max: 1_000_000 });
    const method = oneOf(body.method ?? "card", "Method", ["card", "mobile_money", "bank"] as const);
    const currency = oneOf(body.currency ?? "NGN", "Currency", ["NGN", "GHS", "USD", "KES"] as const);

    if (!paystackKey()) {
      return Response.json(
        { error: "Card/mobile payments are not enabled yet. Set PAYSTACK_SECRET_KEY to activate.", configured: false },
        { status: 503 }
      );
    }

    const reference = newReference();
    const origin = new URL(req.url).origin;
    const channels = method === "card" ? ["card"] : method === "mobile_money" ? ["mobile_money"] : ["bank", "bank_transfer"];

    // Record the intent as pending BEFORE redirecting the user.
    await db.insert(payments).values({
      userId: user.id,
      provider: "paystack",
      method,
      direction: "deposit",
      asset: "USDT",
      currency,
      amount: amount.toFixed(8), // 1:1 USD->USDT for demo; real FX would convert
      fiatAmount: amount.toFixed(2),
      reference,
      requiredConfirmations: 1,
      status: "pending",
      note: `Paystack ${method} deposit initialized`,
    });

    const init = await initializeTransaction({
      email: user.email,
      amount,
      currency,
      reference,
      callbackUrl: `${origin}/dashboard/wallet?ref=${reference}`,
      channels,
    });
    if (!init.ok) return Response.json({ error: init.error }, { status: 502 });

    log.audit("paystack_initialized", { userId: user.id, reference, amount, currency, method });
    return Response.json({ ok: true, authorizationUrl: init.authorizationUrl, reference });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    log.error("paystack_init_error", e);
    return Response.json({ error: "Could not start payment" }, { status: 500 });
  }
}
