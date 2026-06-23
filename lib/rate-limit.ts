import { log } from "@/lib/logger";

// In-memory sliding-window rate limiter. Suitable for single-instance / demo.
// For multi-instance production, back this with Redis (same interface).

type Bucket = { count: number; resetAt: number };

const globalForRl = globalThis as typeof globalThis & {
  __ncfxRateLimit?: Map<string, Bucket>;
};

const store = globalForRl.__ncfxRateLimit ?? new Map<string, Bucket>();
globalForRl.__ncfxRateLimit = store;

// Opportunistic cleanup to prevent unbounded memory growth.
function sweep(now: number) {
  if (store.size < 5000) return;
  for (const [k, b] of store) if (b.resetAt < now) store.delete(k);
}

export type RateResult = { allowed: boolean; remaining: number; retryAfter: number };

export function rateLimit(key: string, limit: number, windowMs: number): RateResult {
  const now = Date.now();
  sweep(now);
  const bucket = store.get(key);
  if (!bucket || bucket.resetAt < now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfter: 0 };
  }
  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { allowed: true, remaining: limit - bucket.count, retryAfter: 0 };
}

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/** Returns a 429 Response if limited, otherwise null. */
export function enforce(req: Request, scope: string, limit: number, windowMs: number): Response | null {
  const key = `${scope}:${clientIp(req)}`;
  const res = rateLimit(key, limit, windowMs);
  if (!res.allowed) {
    log.security("rate_limit_exceeded", { scope, ip: clientIp(req), retryAfter: res.retryAfter });
    return Response.json(
      { error: "Too many requests. Please slow down and try again shortly." },
      { status: 429, headers: { "Retry-After": String(res.retryAfter) } }
    );
  }
  return null;
}
