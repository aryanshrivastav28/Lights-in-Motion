import { NextRequest, NextResponse } from "next/server";
import { getOrdersAsync } from "@/lib/data/orders-store";
import { applyShiprocketSnapshotToOrder } from "@/lib/shipping/shiprocket-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  return NextResponse.json({
    success: true,
    webhookActive: true,
    endpoint: "https://lightinmotionofficial.com/api/shiprocket/webhook",
  });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json().catch(() => null);
    if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) {
      // Shiprocket sends empty test pings when verifying webhook URL
      return NextResponse.json({ success: true, ping: true });
    }

    const awbCode = String(raw.awb || raw.awb_code || "").trim() || undefined;
    const rawChannelOrderId = String(raw.order_id || raw.channel_order_id || "").trim();
    const channelOrderId = rawChannelOrderId.replace(/-R\d+$/i, "");
    const srOrderId = Number(raw.sr_order_id || raw.shiprocket_order_id || 0) || undefined;
    const shipmentId = Number(raw.shipment_id || 0) || undefined;
    const statusText =
      String(raw.current_status || raw.shipment_status || raw.status || "").trim() ||
      undefined;
    const courierName = String(raw.courier_name || raw.courier || "").trim() || undefined;

    const orders = await getOrdersAsync();
    const matched = orders.find(
      (o) =>
        (rawChannelOrderId && o.id.toUpperCase() === rawChannelOrderId.toUpperCase()) ||
        (channelOrderId && o.id.toUpperCase() === channelOrderId.toUpperCase()) ||
        (srOrderId && o.shiprocketOrderId === srOrderId) ||
        (shipmentId && o.shiprocketShipmentId === shipmentId) ||
        (awbCode &&
          o.fulfillment.trackingNumber &&
          o.fulfillment.trackingNumber.toUpperCase() === awbCode.toUpperCase())
    );

    if (!matched) {
      return NextResponse.json({
        success: true,
        matched: false,
        message: "Webhook received; no matching store order found.",
      });
    }

    const res = await applyShiprocketSnapshotToOrder(
      matched,
      {
        shiprocketOrderId: srOrderId || matched.shiprocketOrderId,
        shipmentId: shipmentId || matched.shiprocketShipmentId,
        status: statusText,
        awbCode,
        courierName,
      },
      true
    );

    return NextResponse.json({
      success: true,
      matched: true,
      changed: res.changed,
      orderId: res.order.id,
      fulfillmentStatus: res.order.fulfillment.status,
      deliveryStatus: res.order.deliveryStatus,
    });
  } catch (error) {
    console.error("Shiprocket webhook error:", error);
    return NextResponse.json(
      { success: false, error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
