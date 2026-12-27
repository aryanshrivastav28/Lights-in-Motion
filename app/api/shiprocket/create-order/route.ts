import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/admin-auth";
import { getOrdersAsync, updateOrderStatusAsync } from "@/lib/data/orders-store";
import { shiprocket } from "@/lib/shipping/shiprocket";

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const { orderId } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, error: "Order ID required" }, { status: 400 });
    }

    const orders = await getOrdersAsync();
    const order = orders.find((o) => o.id === orderId);

    if (!order) {
      return NextResponse.json({ success: false, error: "Order not found in store" }, { status: 404 });
    }

    const result = await shiprocket.createOrder({
      orderId: order.id,
      orderDate: order.createdAt,
      customer: order.customer,
      delivery: order.delivery,
      items: order.items,
      paymentMethod: order.payment.method,
      paymentStatus: order.payment.status,
      subtotal: order.subtotal,
      discount: order.discount,
      shipping: order.shipping,
      total: order.total,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    const hasAwb = Boolean(result.awbCode);
    const updated = await updateOrderStatusAsync(order.id, {
      shiprocketOrderId: result.orderId,
      shiprocketShipmentId: result.shipmentId,
      fulfillment: {
        status: hasAwb ? "In Transit" : "Unfulfilled",
        trackingNumber: result.awbCode || undefined,
        carrier: hasAwb ? "Shiprocket Logistics" : undefined,
        fulfilledAt: hasAwb ? new Date().toISOString() : undefined,
      },
      deliveryStatus: hasAwb ? "In transit" : undefined,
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
