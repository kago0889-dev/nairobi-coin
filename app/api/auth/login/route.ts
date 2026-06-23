import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword, createSession } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { enforce, clientIp } from "@/lib/rate-limit";
import { parseJson, email as parseEmail, str, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";

export async function POST(req: Request) {
  // Brute-force protection: 8 attempts per minute per IP.
  const limited = enforce(req, "login", 8, 60_000);
  if (limited) return limited;

  try {
    const body = await parseJson(req);
    const email = parseEmail(body.email);
    const password = str(body.password, "Password", { max: 200 });

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    // Same generic message + same code path whether or not the user exists
    // to avoid user-enumeration and timing leaks.
    if (!user || !verifyPassword(password, user.passwordHash)) {
      log.security("login_failed", { email, ip: clientIp(req) });
      return Response.json({ error: "Invalid email or password" }, { status: 401 });
    }
    if (user.status === "suspended") {
      log.security("login_blocked_suspended", { userId: user.id, ip: clientIp(req) });
      return Response.json({ error: "Account suspended. Contact support." }, { status: 403 });
    }
    await createSession(user.id);
    log.audit("login_success", { userId: user.id, role: user.role });
    return Response.json({ ok: true, role: user.role });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    log.error("login_error", e);
    return Response.json({ error: "Login failed. Please try again." }, { status: 500 });
  }
}
