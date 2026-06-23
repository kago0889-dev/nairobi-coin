import type { User } from "@/db/schema";

export const PREMIUM_PRICE_USDT = 20; // per 30 days
export const PREMIUM_DAYS = 30;

/** True if the user currently has an active premium plan. */
export function isPremium(user: Pick<User, "plan" | "premiumUntil" | "role">): boolean {
  if (user.role === "admin") return true;
  if (user.plan !== "premium") return false;
  if (!user.premiumUntil) return false;
  return new Date(user.premiumUntil).getTime() > Date.now();
}
