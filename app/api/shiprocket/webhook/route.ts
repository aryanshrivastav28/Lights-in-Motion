import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getOrdersAsync } from "@/lib/data/orders-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import { applyShiprocketSnapshotToOrder } from "@/lib/shipping/shiprocket-sync";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function verifyShiprocketWebhookSecret(req: NextRequest): boolean {
  const secret = (process.env.SHIPROCKET_WEBHOOK_SECRET || "").trim();
  if (!secret) return true;
  const provided = (
    req.headers.get("x-api-key") ||
    req.headers.get("x-shiprocket-token") ||
    req.nextUrl.searchParams.get("token") ||
    ""
  ).trim();
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET() {
  return NextResponse.json({
    success: true,
    webhookActive: true,
    endpoint: "https://lightinmotionofficial.com/api/shiprocket/webhook",
  });
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "sr_webhook",
    max: 120,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  if (!verifyShiprocketWebhookSecret(req)) {
    return NextResponse.json({ success: false, error: "Invalid webhook token" }, { status: 401 });
  }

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

    // Verify status directly from Shiprocket's authenticated API when no static webhook secret is configured
    let verifiedSnapshot = {
      shiprocketOrderId: srOrderId || matched.shiprocketOrderId,
      shipmentId: shipmentId || matched.shiprocketShipmentId,
      status: statusText,
      awbCode,
      courierName,
    };

    const hasStaticSecret = Boolean((process.env.SHIPROCKET_WEBHOOK_SECRET || "").trim());
    const lookupSrId = srOrderId || matched.shiprocketOrderId;
    if (!hasStaticSecret && shiprocket.isConfigured() && lookupSrId) {
      const liveSr = await shiprocket.getOrderStatus(lookupSrId).catch(() => null);
      if (!liveSr || !liveSr.success) {
        return NextResponse.json(
          { success: false, error: "Could not verify Shiprocket order status." },
          { status: 403 }
        );
      }
      verifiedSnapshot = {
        shiprocketOrderId: lookupSrId,
        shipmentId: liveSr.shipmentId || verifiedSnapshot.shipmentId,
        status: liveSr.status || verifiedSnapshot.status,
        awbCode: liveSr.awbCode || verifiedSnapshot.awbCode,
        courierName: liveSr.courierName || verifiedSnapshot.courierName,
      };
    }

    const res = await applyShiprocketSnapshotToOrder(matched, verifiedSnapshot, true);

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
