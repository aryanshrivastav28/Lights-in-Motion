import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { contact, delivery, paymentMethod, items, subtotal, total, discountCode } = body;

    const orderId = `LIM-ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    console.log(`[NEW LIGHTINMOTION ORDER PLACED] [${orderId}]`, {
      orderId,
      customer: `${delivery.firstName} ${delivery.lastName}`,
      email: contact.email,
      phone: delivery.phone,
      address: `${delivery.address}, ${delivery.apartment ? delivery.apartment + ", " : ""}${delivery.city}, ${delivery.state} - ${delivery.pinCode}`,
      paymentMethod,
      itemCount: items?.length || 0,
      total,
      discountCode,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      orderId,
      message: "Order placed successfully! You will receive confirmation on WhatsApp and Email.",
    });
  } catch (error) {
    console.error("Order processing error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process order. Please try again." },
      { status: 500 }
    );
  }
}
