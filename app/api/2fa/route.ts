import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { generateSecret, otpauthUrl, verifyTotp } from "@/lib/totp";
import { parseJson, oneOf, str, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const action = oneOf(body.action, "Action", ["setup", "enable", "disable"] as const);

    if (action === "setup") {
      const secret = generateSecret();
      await db.update(users).set({ twoFactorPending: secret }).where(eq(users.id, user.id));
      return Response.json({
        ok: true,
        secret,
        otpauth: otpauthUrl(secret, user.email),
      });
    }

    if (action === "enable") {
      const token = str(body.token, "Code", { min: 6, max: 6 });
      const secret = user.twoFactorPending ?? "";
      if (!secret) return Response.json({ error: "Start setup first" }, { status: 400 });
      if (!verifyTotp(secret, token)) return Response.json({ error: "Invalid code. Try again." }, { status: 400 });
      await db.update(users).set({ twoFactorEnabled: true, twoFactorSecret: secret, twoFactorPending: "" }).where(eq(users.id, user.id));
      log.audit("2fa_enabled", { userId: user.id });
      return Response.json({ ok: true });
    }

    // disable
    await db.update(users).set({ twoFactorEnabled: false, twoFactorSecret: "", twoFactorPending: "" }).where(eq(users.id, user.id));
    log.audit("2fa_disabled", { userId: user.id });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    return Response.json({ error: "2FA operation failed" }, { status: 500 });
  }
}
