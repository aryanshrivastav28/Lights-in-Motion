import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/admin-auth";
import { editOrderAsync, getOrdersAsync, updateOrderStatusAsync } from "@/lib/data/orders-store";
import { velocity } from "@/lib/shipping/velocity";

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const { orderId, forceRepush } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, error: "Order ID required" }, { status: 400 });
    }

    const orders = await getOrdersAsync();
    const order = orders.find((o) => o.id === orderId);

    if (!order) {
      return NextResponse.json({ success: false, error: "Order not found in store" }, { status: 404 });
    }

    const isRepush = Boolean(forceRepush && order.velocityOrderId);
    const externalOrderId = isRepush
      ? `${order.id}-V${Date.now().toString().slice(-4)}`
      : order.id;

    const result = await velocity.createOrder({
      orderId: externalOrderId,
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
    const velSuccessNote = `Published to Velocity Shipping (Order ID: ${result.orderId || "-"}, Shipment ID: ${result.shipmentId || "-"})`;
    const cleanedPrevNotes = (order.notes || "")
      .split(/\s*\|\s*/)
      .filter(
        (part) =>
          part.trim() &&
          !/^Velocity\s+(auto-publish\s+)?notice:/i.test(part.trim()) &&
          !/^Published\s+to\s+Velocity/i.test(part.trim())
      );
    const nextNotes = [...cleanedPrevNotes, velSuccessNote].join(" | ");

    await updateOrderStatusAsync(order.id, {
      velocityOrderId: result.orderId,
      velocityShipmentId: result.shipmentId,
      velocityAwbCode: result.awbCode,
      velocityWarehouseId: result.warehouseId,
      velocityCancelled: false,
      notes: nextNotes,
      fulfillment: {
        status: hasAwb && order.fulfillment.status === "Unfulfilled" ? "In Transit" : order.fulfillment.status,
        trackingNumber: result.awbCode || order.fulfillment.trackingNumber,
        carrier:
          hasAwb && !order.fulfillment.carrier
            ? "Velocity Shipping"
            : order.fulfillment.carrier,
        fulfilledAt:
          hasAwb && !order.fulfillment.fulfilledAt
            ? new Date().toISOString()
            : order.fulfillment.fulfilledAt,
      },
      deliveryStatus:
        hasAwb && (!order.deliveryStatus || order.deliveryStatus === "Not shipped")
          ? "In transit"
          : order.deliveryStatus,
    });

    const logged = await editOrderAsync(order.id, {
      timelineEvent: {
        message: `Pushed order to Velocity Shipping (Order: ${result.orderId || "-"}, Shipment: ${result.shipmentId || "-"})`,
        detail: result.awbCode ? `AWB: ${result.awbCode}` : undefined,
        author: "Velocity Sync",
        type: "fulfillment",
      },
    }).catch(() => null);

    return NextResponse.json({
      success: true,
      velocity: result,
      order: logged?.order || (await getOrdersAsync()).find((o) => o.id === order.id),
      message: `Order successfully pushed to Velocity Shipping! (Order ID: ${result.orderId || result.shipmentId})`,
    });
  } catch (error: any) {
    console.error("Velocity API handler error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
