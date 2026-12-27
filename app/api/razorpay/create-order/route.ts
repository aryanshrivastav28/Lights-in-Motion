import { NextRequest, NextResponse } from "next/server";
import { createRazorpayOrder } from "@/lib/payments/razorpay";
import { computeVerifiedCheckoutPricing } from "@/lib/security/checkout-pricing";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "rzp_create",
    max: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) return limited;

  try {
    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret || keyId === "rzp_test_placeholder_key_id") {
      return NextResponse.json(
        { success: false, error: "Razorpay credentials not configured in environment variables." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const { items, discountCode, customerEmail, customerPhone, notes } = body;

    const pricing = await computeVerifiedCheckoutPricing(items, discountCode);
    if (!pricing.ok) {
      return NextResponse.json(
        { success: false, error: pricing.error },
        { status: pricing.status }
      );
    }

    if (pricing.total <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid order total." },
        { status: 400 }
      );
    }

    const orderNumber = `LIM-${Date.now()}`;
    const amountInPaisa = Math.round(pricing.total * 100);

    const razorpayOrder = await createRazorpayOrder({
      amountInPaisa,
      orderNumber,
      customerEmail: customerEmail || "",
      customerPhone: customerPhone || "",
      notes: notes || {},
    });

    return NextResponse.json({
      success: true,
      order: razorpayOrder,
      keyId,
      verifiedTotal: pricing.total,
    });
  } catch (error: any) {
    console.error("[RAZORPAY CREATE ORDER ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to create Razorpay order." },
      { status: 500 }
    );
  }
}
