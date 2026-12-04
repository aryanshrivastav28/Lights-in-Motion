import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  isGoogleOAuthConfigured,
  upsertGoogleCustomer,
} from "@/lib/data/customers-store";

export const dynamic = "force-dynamic";

function resolveSafeRedirect(nextParam?: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/";
  }
  return nextParam;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");
  const errorParam = searchParams.get("error");

  let nextPath = "/";
  let nonceFromState = "";
  if (stateParam) {
    try {
      const parsed = JSON.parse(Buffer.from(stateParam, "base64url").toString("utf8"));
      nextPath = resolveSafeRedirect(parsed?.next);
      nonceFromState = String(parsed?.nonce || "");
    } catch {
      nextPath = "/";
    }
  }

  const redirectBack = (statusKey: string, statusVal: string) => {
    const target = new URL(nextPath, origin);
    target.searchParams.set(statusKey, statusVal);
    const res = NextResponse.redirect(target);
    res.cookies.delete("lim_google_oauth_state");
    return res;
  };

  if (errorParam) {
    return redirectBack("auth_error", errorParam === "access_denied" ? "cancelled" : "google_failed");
  }

  const cookieNonce = request.cookies.get("lim_google_oauth_state")?.value;
  if (!code || !cookieNonce || cookieNonce !== nonceFromState) {
    return redirectBack("auth_error", "invalid_state");
  }

  if (!isGoogleOAuthConfigured()) {
    return redirectBack("auth_error", "google_not_configured");
  }

  try {
    const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET!.trim();
    const redirectUri = `${origin}/api/auth/google/callback`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson?.access_token) {
      return redirectBack("auth_error", "google_token_failed");
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const userInfo = await userRes.json();
    if (!userRes.ok || !userInfo?.email) {
      return redirectBack("auth_error", "google_profile_failed");
    }

    const customer = await upsertGoogleCustomer({
      email: String(userInfo.email),
      name: String(userInfo.name || userInfo.given_name || userInfo.email.split("@")[0]),
      googleId: String(userInfo.sub || ""),
      avatar: typeof userInfo.picture === "string" ? userInfo.picture : undefined,
    });

    const target = new URL(nextPath, origin);
    target.searchParams.set("auth", "google_success");
    const response = NextResponse.redirect(target);
    response.cookies.delete("lim_google_oauth_state");
    attachSessionCookie(response, customer);
    return response;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return redirectBack("auth_error", "google_failed");
  }
}
