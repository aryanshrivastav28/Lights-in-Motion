import { NextRequest, NextResponse } from "next/server";
import { verifyPaymentSignature } from "@/lib/payments/razorpay";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { success: false, verified: false, error: "Missing required Razorpay signature parameters." },
        { status: 400 }
      );
    }

    const verified = verifyPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!verified) {
      return NextResponse.json(
        { success: false, verified: false, error: "Invalid payment signature." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      verified: true,
    });
  } catch (error: any) {
    console.error("[RAZORPAY VERIFY SIGNATURE ERROR]", error);
    return NextResponse.json(
      { success: false, verified: false, error: error?.message || "Signature verification failed." },
      { status: 500 }
    );
  }
}
