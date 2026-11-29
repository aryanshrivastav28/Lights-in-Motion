import { NextRequest, NextResponse } from "next/server";
import { getOrders, updateOrderStatus } from "@/lib/data/orders-store";
import { shiprocket } from "@/lib/shipping/shiprocket";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { orderId } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, error: "Order ID required" }, { status: 400 });
    }

    const orders = getOrders();
    const order = orders.find((o) => o.id === orderId);

    if (!order) {
      return NextResponse.json({ success: false, error: "Order not found in store" }, { status: 404 });
    }

    const result = await shiprocket.createOrder({
      orderId: order.id,
      customer: order.customer,
      delivery: order.delivery,
      items: order.items,
      paymentMethod: order.payment.method,
      subtotal: order.subtotal,
      total: order.total,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    // Update store order with Shiprocket shipment details
    const updated = updateOrderStatus(order.id, {
      fulfillment: {
        status: "In Transit",
        trackingNumber: result.awbCode || `SR-SHP-${result.shipmentId}`,
        carrier: "Shiprocket Logistics",
        fulfilledAt: new Date().toISOString(),
      },
      notes: `Shiprocket Order ID: ${result.orderId}, Shipment ID: ${result.shipmentId}`,
    });

    return NextResponse.json({
      success: true,
      shiprocket: result,
      order: updated,
      message: `Order successfully pushed to Shiprocket! (Shipment ID: ${result.shipmentId})`,
    });
  } catch (error: any) {
    console.error("Shiprocket API handler error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
