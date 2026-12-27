import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "newsletter_post",
    max: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) return limited;
  try {
    const { email } = await req.json();

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    console.log(`[LIGHTINMOTION NEWSLETTER SUBSCRIPTION]`, {
      email,
      subscribedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      message: "Thank you for subscribing to LIGHTINMOTION. Welcome to the ambient lighting inner circle!",
    });
  } catch (error) {
    console.error("Newsletter error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to process subscription right now." },
      { status: 500 }
    );
  }
}
