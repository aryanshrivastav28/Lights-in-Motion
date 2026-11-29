import { NextRequest, NextResponse } from "next/server";
import { createRazorpayOrder } from "@/lib/payments/razorpay";

export async function POST(req: NextRequest) {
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
    const { amount, customerEmail, customerPhone, notes } = body;

    if (!amount || amount <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid order amount." },
        { status: 400 }
      );
    }

    const orderNumber = `LIM-${Date.now()}`;
    const amountInPaisa = Math.round(Number(amount) * 100);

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
    });
  } catch (error: any) {
    console.error("[RAZORPAY CREATE ORDER ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to create Razorpay order." },
      { status: 500 }
    );
  }
}
