import { NextRequest, NextResponse } from "next/server";
import {
  attachAdminSessionCookie,
  checkLoginRateLimit,
  clearAdminSessionCookie,
  clearFailedLoginAttempts,
  getAdminSession,
  getClientIp,
  recordFailedLoginAttempt,
  signAdminSessionToken,
  verifyAdminCredentials,
} from "@/lib/security/admin-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) {
    return NextResponse.json(
      { authenticated: false },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  return NextResponse.json(
    { authenticated: true, email: session.email },
    { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "Too many failed login attempts. Please try again later.",
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          ...(limit.retryAfterSec
            ? { "Retry-After": String(limit.retryAfterSec) }
            : {}),
        },
      }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const auth = verifyAdminCredentials(email, password);
    if (auth.misconfigured) {
      return NextResponse.json(
        {
          success: false,
          error: "Admin authentication is not configured on the server.",
        },
        { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    if (!auth.ok || !auth.normalizedEmail) {
      recordFailedLoginAttempt(ip);
      return NextResponse.json(
        {
          success: false,
          error: "Invalid credentials.",
        },
        { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const token = signAdminSessionToken(auth.normalizedEmail);
    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Session signing secret is not configured on the server.",
        },
        { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    clearFailedLoginAttempts(ip);
    const response = NextResponse.json(
      { success: true, email: auth.normalizedEmail },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    attachAdminSessionCookie(response, token);
    return response;
  } catch {
    return NextResponse.json(
      { success: false, error: "Authentication failed." },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
  clearAdminSessionCookie(response);
  return response;
}
