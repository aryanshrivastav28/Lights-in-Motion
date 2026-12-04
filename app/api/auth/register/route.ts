import { NextRequest, NextResponse } from "next/server";
import { attachSessionCookie, registerCustomer } from "@/lib/data/customers-store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name : "";
    const email = typeof body?.email === "string" ? body.email : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const result = await registerCustomer({ name, email, password });
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const response = NextResponse.json(
      { success: true, user: result.user },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    attachSessionCookie(response, result.user);
    return response;
  } catch (error) {
    console.error("Register API error:", error);
    return NextResponse.json(
      { success: false, error: "Could not complete registration. Please try again." },
      { status: 500 }
    );
  }
}
