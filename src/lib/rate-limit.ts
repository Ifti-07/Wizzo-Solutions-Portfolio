import "server-only";
import { headers } from "next/headers";

type Bucket = {
  count: number;
  resetAt: number;
};

const globalForRateLimit = globalThis as typeof globalThis & {
  __wizzoRateLimitStore?: Map<string, Bucket>;
};

const store =
  globalForRateLimit.__wizzoRateLimitStore ?? new Map<string, Bucket>();
globalForRateLimit.__wizzoRateLimitStore = store;

export async function getClientIp(): Promise<string> {
  try {
    const h = await headers();
    const vercelIp = h.get("x-vercel-forwarded-for");
    if (vercelIp) return vercelIp.split(",")[0].trim();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
    const realIp = h.get("x-real-ip");
    if (realIp) return realIp.trim();
  } catch {
    // headers() may not be available outside request context
  }
  return "unknown";
}

/**
 * Simple sliding-window rate limiter.
 * Note: In serverless environments, state is per-instance and best-effort.
 */
export async function checkRateLimit(
  namespace: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const ip = await getClientIp();
  const key = `${namespace}:${ip}`;
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
