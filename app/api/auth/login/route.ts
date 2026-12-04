import { NextRequest, NextResponse } from "next/server";
import { attachSessionCookie, authenticateCustomer } from "@/lib/data/customers-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body?.email === "string" ? body.email : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const result = await authenticateCustomer({ email, password });
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const response = NextResponse.json(
      { success: true, user: result.user },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    attachSessionCookie(response, result.user);
    return response;
  } catch (error) {
    console.error("Login API error:", error);
    return NextResponse.json(
      { success: false, error: "Sign in failed. Please try again." },
      { status: 500 }
    );
  }
}
