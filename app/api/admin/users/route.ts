import { db } from "@/db";
import { users, wallets } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { hashPassword, generateReferralCode } from "@/lib/auth";
import { parseJson, intId, str, email as parseEmail, oneOf, num, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { and, eq, ne, sql } from "drizzle-orm";

const ASSETS = ["USDT", "BTC", "ETH", "SOL"] as const;

// CREATE a new user (admin only)
export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await parseJson(req);
    const email = parseEmail(body.email);
    const fullName = str(body.fullName, "Full name", { min: 2, max: 120 });
    const password = str(body.password, "Password", { min: 6, max: 200 });
    const role = body.role ? oneOf(body.role, "Role", ["user", "admin"] as const) : "user";

    const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (exists.length > 0) return Response.json({ error: "Email already registered" }, { status: 409 });

    const [user] = await db
      .insert(users)
      .values({
        email,
        passwordHash: hashPassword(password),
        fullName,
        role,
        referralCode: generateReferralCode(),
      })
      .returning();
    await db.insert(wallets).values({ userId: user.id, asset: "USDT", available: "0", pending: "0", locked: "0" });
    log.audit("admin_user_created", { adminId: admin.id, newUserId: user.id, role });
    return Response.json({ ok: true, id: user.id });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    log.error("admin_create_error", e);
    return Response.json({ error: "Create failed" }, { status: 500 });
  }
}

// UPDATE an existing user (admin only)
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await parseJson(req);
    const userId = intId(body.id, "User id");

    const target = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (target.length === 0) return Response.json({ error: "User not found" }, { status: 404 });

    const updates: Record<string, unknown> = {};
    if (body.fullName !== undefined) updates.fullName = str(body.fullName, "Full name", { min: 2, max: 120 });
    if (body.email !== undefined) {
      const email = parseEmail(body.email);
      const dupe = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, userId)))
        .limit(1);
      if (dupe.length > 0) return Response.json({ error: "Email already in use" }, { status: 409 });
      updates.email = email;
    }
    if (body.role !== undefined) updates.role = oneOf(body.role, "Role", ["user", "admin"] as const);
    if (body.status !== undefined) updates.status = oneOf(body.status, "Status", ["active", "suspended"] as const);
    if (body.kycStatus !== undefined)
      updates.kycStatus = oneOf(body.kycStatus, "KYC status", ["unverified", "pending", "verified"] as const);
    if (body.country !== undefined) updates.country = str(body.country, "Country", { required: false, max: 100 });
    if (body.phone !== undefined) updates.phone = str(body.phone, "Phone", { required: false, max: 40 });
    if (body.twoFactorEnabled !== undefined) updates.twoFactorEnabled = !!body.twoFactorEnabled;
    if (body.password) updates.passwordHash = hashPassword(str(body.password, "Password", { min: 6, max: 200 }));

    // Guardrail: an admin cannot suspend or demote their own account (avoids self-lockout).
    if (userId === admin.id) {
      if (updates.status === "suspended") return Response.json({ error: "You cannot suspend your own account" }, { status: 400 });
      if (updates.role === "user") return Response.json({ error: "You cannot remove your own admin role" }, { status: 400 });
    }

    if (Object.keys(updates).length > 0) {
      await db.update(users).set(updates).where(eq(users.id, userId));
    }

    // Optional wallet balance edit
    if (body.wallet && typeof body.wallet === "object") {
      const w = body.wallet as Record<string, unknown>;
      const asset = oneOf(w.asset, "Asset", ASSETS);
      const vals: Record<string, string> = {};
      if (w.available !== undefined && w.available !== "")
        vals.available = num(w.available, "Available", { min: 0, max: 1e18 }).toFixed(8);
      if (w.pending !== undefined && w.pending !== "")
        vals.pending = num(w.pending, "Pending", { min: 0, max: 1e18 }).toFixed(8);
      if (w.locked !== undefined && w.locked !== "")
        vals.locked = num(w.locked, "Locked", { min: 0, max: 1e18 }).toFixed(8);

      if (Object.keys(vals).length > 0) {
        const existing = await db
          .select({ id: wallets.id })
          .from(wallets)
          .where(and(eq(wallets.userId, userId), eq(wallets.asset, asset)))
          .limit(1);
        if (existing.length > 0) {
          await db.update(wallets).set(vals).where(eq(wallets.id, existing[0].id));
        } else {
          await db.insert(wallets).values({
            userId,
            asset,
            available: vals.available ?? "0",
            pending: vals.pending ?? "0",
            locked: vals.locked ?? "0",
          });
        }
        log.audit("admin_wallet_adjusted", { adminId: admin.id, userId, asset, vals });
      }
    }

    log.audit("admin_user_updated", { adminId: admin.id, userId, fields: Object.keys(updates) });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    log.error("admin_update_error", e);
    return Response.json({ error: "Update failed" }, { status: 500 });
  }
}

// DELETE a user (admin only)
export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await parseJson(req);
    const userId = intId(body.id, "User id");

    if (userId === admin.id) {
      return Response.json({ error: "You cannot delete your own account" }, { status: 400 });
    }
    // Prevent deleting the last remaining admin.
    const target = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (target.length === 0) return Response.json({ error: "User not found" }, { status: 404 });
    if (target[0].role === "admin") {
      const admins = await db.select({ c: sql<number>`count(*)` }).from(users).where(eq(users.role, "admin"));
      if (Number(admins[0]?.c ?? 0) <= 1) {
        return Response.json({ error: "Cannot delete the last admin" }, { status: 400 });
      }
    }

    // FK cascade removes wallets/positions/etc. automatically.
    await db.delete(users).where(eq(users.id, userId));
    log.audit("admin_user_deleted", { adminId: admin.id, deletedUserId: userId });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    log.error("admin_delete_error", e);
    return Response.json({ error: "Delete failed" }, { status: 500 });
  }
}
