import { db } from "@/db";
import { users, wallets, transactions } from "@/db/schema";
import { hashPassword, createSession, generateReferralCode } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { enforce, clientIp } from "@/lib/rate-limit";
import { parseJson, email as parseEmail, str, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";

export async function POST(req: Request) {
  // Anti-abuse: cap account creation per IP.
  const limited = enforce(req, "register", 5, 60_000);
  if (limited) return limited;

  try {
    const body = await parseJson(req);
    const email = parseEmail(body.email);
    const password = str(body.password, "Password", { min: 6, max: 200 });
    if (password.length < 6) {
      throw new ValidationError("Password must be at least 6 characters");
    }
    const fullName = str(body.fullName, "Full name", { min: 2, max: 120 });
    const country = str(body.country, "Country", { required: false, max: 100 });
    const phone = str(body.phone, "Phone", { required: false, max: 40 });
    const referralCode = str(body.referralCode, "Referral code", { required: false, max: 20 });

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return Response.json({ error: "Email already registered" }, { status: 409 });
    }

    let referredBy: number | null = null;
    if (referralCode) {
      const ref = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.referralCode, referralCode))
        .limit(1);
      if (ref.length > 0) referredBy = ref[0].id;
    }

    const [user] = await db
      .insert(users)
      .values({
        email,
        passwordHash: hashPassword(password),
        fullName,
        country,
        phone,
        referralCode: generateReferralCode(),
        referredBy,
      })
      .returning();

    // New accounts start with empty wallets. Users fund via Deposit.
    await db.insert(wallets).values([
      { userId: user.id, asset: "USDT", available: "0", pending: "0", locked: "0" },
      { userId: user.id, asset: "BTC", available: "0", pending: "0", locked: "0" },
      { userId: user.id, asset: "ETH", available: "0", pending: "0", locked: "0" },
    ]);

    // Record the referral relationship (commission settles from real activity, not free credit).
    if (referredBy && referredBy !== user.id) {
      await db.insert(transactions).values({
        userId: referredBy,
        type: "referral",
        method: "Direct Referral",
        asset: "USDT",
        amount: "0",
        status: "pending",
        note: `New referral signed up: ${fullName}`,
      });
    }

    await createSession(user.id);
    log.audit("user_registered", { userId: user.id, referredBy, ip: clientIp(req) });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    log.error("register_error", e);
    return Response.json({ error: "Registration failed. Please try again." }, { status: 500 });
  }
}
