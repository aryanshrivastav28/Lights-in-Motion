import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isGoogleOAuthConfigured } from "@/lib/data/customers-store";

export const dynamic = "force-dynamic";

function resolveSafeRedirect(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/";
  }
  return nextParam;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const returnTo = resolveSafeRedirect(searchParams.get("next"));

  if (!isGoogleOAuthConfigured()) {
    const redirectUrl = new URL(returnTo, origin);
    redirectUrl.searchParams.set("auth_error", "google_not_configured");
    return NextResponse.redirect(redirectUrl);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const redirectUri = `${origin}/api/auth/google/callback`;
  const nonce = crypto.randomBytes(16).toString("hex");
  const statePayload = Buffer.from(
    JSON.stringify({ nonce, next: returnTo }),
    "utf8"
  ).toString("base64url");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("access_type", "online");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", statePayload);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set("lim_google_oauth_state", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
