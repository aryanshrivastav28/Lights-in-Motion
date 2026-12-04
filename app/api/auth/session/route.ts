import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionUserFromRequest,
  isGoogleOAuthConfigured,
} from "@/lib/data/customers-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const user = getSessionUserFromRequest(request);
  return NextResponse.json(
    {
      success: true,
      authenticated: Boolean(user),
      user,
      googleEnabled: isGoogleOAuthConfigured(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function DELETE() {
  const response = NextResponse.json(
    { success: true, authenticated: false, user: null },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
  clearSessionCookie(response);
  return response;
}
