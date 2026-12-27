import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "./admin-auth";

const globalForRateLimit = globalThis as unknown as {
  __limRateLimits?: Map<string, { count: number; resetAt: number }>;
};

if (!globalForRateLimit.__limRateLimits) {
  globalForRateLimit.__limRateLimits = new Map();
}

export function enforceRateLimit(
  req: NextRequest,
  options: { keyPrefix: string; max: number; windowMs: number }
): NextResponse | null {
  const ip = getClientIp(req);
  const key = `${options.keyPrefix}:${ip}`;
  const now = Date.now();
  const store = globalForRateLimit.__limRateLimits!;

  if (store.size > 10000) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) store.delete(k);
    }
  }

  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + options.windowMs });
    return null;
  }

  if (current.count >= options.max) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return NextResponse.json(
      {
        success: false,
        error: "Too many requests. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "Retry-After": String(retryAfterSec),
        },
      }
    );
  }

  current.count += 1;
  return null;
}
