import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export const ADMIN_SESSION_COOKIE = "lim_admin_session";
const ADMIN_SESSION_MAX_AGE_SEC = 60 * 60 * 12; // 12 hours

const globalForAdminAuth = globalThis as unknown as {
  __limDevEphemeralSecret?: string;
  __limAdminLoginAttempts?: Map<string, { count: number; resetAt: number }>;
};

if (!globalForAdminAuth.__limAdminLoginAttempts) {
  globalForAdminAuth.__limAdminLoginAttempts = new Map();
}

function getSigningSecret(): string | null {
  const configured =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    "";
  if (configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    if (!globalForAdminAuth.__limDevEphemeralSecret) {
      globalForAdminAuth.__limDevEphemeralSecret = crypto
        .randomBytes(32)
        .toString("hex");
    }
    return globalForAdminAuth.__limDevEphemeralSecret;
  }
  return null;
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkLoginRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSec?: number;
} {
  const now = Date.now();
  const store = globalForAdminAuth.__limAdminLoginAttempts!;
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) store.delete(k);
    }
  }

  const record = store.get(ip);
  if (!record || record.resetAt <= now) {
    return { allowed: true };
  }
  if (record.count >= 8) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

export function recordFailedLoginAttempt(ip: string): void {
  const now = Date.now();
  const store = globalForAdminAuth.__limAdminLoginAttempts!;
  const existing = store.get(ip);
  if (!existing || existing.resetAt <= now) {
    store.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    store.set(ip, { count: existing.count + 1, resetAt: existing.resetAt });
  }
}

export function clearFailedLoginAttempts(ip: string): void {
  globalForAdminAuth.__limAdminLoginAttempts?.delete(ip);
}

export function verifyAdminCredentials(email: string, password: string): {
  ok: boolean;
  misconfigured?: boolean;
  normalizedEmail?: string;
} {
  const configuredEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const configuredPassword = process.env.ADMIN_PASSWORD || "";

  if (!configuredEmail || !configuredPassword) {
    return { ok: false, misconfigured: true };
  }

  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPassword = String(password || "");
  if (!cleanEmail || !cleanPassword) {
    return { ok: false };
  }

  const emailMatch = constantTimeEquals(cleanEmail, configuredEmail);
  const passwordMatch = constantTimeEquals(cleanPassword, configuredPassword);
  if (!emailMatch || !passwordMatch) {
    return { ok: false };
  }

  return { ok: true, normalizedEmail: configuredEmail };
}

interface AdminSessionPayload {
  role: "admin";
  email: string;
  iat: number;
  exp: number;
}

export function signAdminSessionToken(email: string): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;

  const now = Date.now();
  const payload: AdminSessionPayload = {
    role: "admin",
    email,
    iat: now,
    exp: now + ADMIN_SESSION_MAX_AGE_SEC * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(
  token?: string | null
): AdminSessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const secret = getSigningSecret();
  if (!secret) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  const sigBufA = Buffer.from(providedSig, "utf8");
  const sigBufB = Buffer.from(expectedSig, "utf8");
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as AdminSessionPayload;
    if (
      !parsed ||
      parsed.role !== "admin" ||
      typeof parsed.email !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getAdminSession(req: NextRequest): AdminSessionPayload | null {
  const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}

export function isAdminRequest(req: NextRequest): boolean {
  return Boolean(getAdminSession(req));
}

export function requireAdmin(req: NextRequest): NextResponse | null {
  if (isAdminRequest(req)) return null;
  return NextResponse.json(
    { success: false, error: "Unauthorized" },
    {
      status: 401,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

export function attachAdminSessionCookie(
  response: NextResponse,
  token: string
): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SEC,
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function hasAdminServerSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
    return Boolean(verifyAdminSessionToken(token));
  } catch {
    return false;
  }
}
