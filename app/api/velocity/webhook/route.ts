import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getOrdersAsync } from "@/lib/data/orders-store";
import { velocity } from "@/lib/shipping/velocity";
import { applyVelocitySnapshotToOrder } from "@/lib/shipping/velocity-sync";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  return NextResponse.json({
    success: true,
    webhookActive: true,
    endpoint: "https://www.lightinmotionofficial.com/api/velocity/webhook",
  });
}

function verifyWebhookAuth(req: NextRequest, rawText: string): boolean {
  const secret = (process.env.VELOCITY_WEBHOOK_SECRET || "").trim();
  if (!secret) return true;

  const apiKeyHeader = (req.headers.get("x-api-key") || "").trim();
  if (apiKeyHeader && apiKeyHeader === secret) {
    return true;
  }

  const sigHeader = (
    req.headers.get("x-velocity-signature") ||
    req.headers.get("x-hmac-sha256") ||
    req.headers.get("x-signature") ||
    ""
  ).trim();
  if (!sigHeader) return false;

  const ts = (
    req.headers.get("x-velocity-timestamp") ||
    req.headers.get("x-timestamp") ||
    ""
  ).trim();
  const payloadToSign = ts ? `${ts}.${rawText}` : rawText;

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(payloadToSign)
    .digest("hex");
  const expectedBase64 = crypto
    .createHmac("sha256", secret)
    .update(payloadToSign)
    .digest("base64");

  const cleanedSig = sigHeader.replace(/^sha256=/i, "");
  return cleanedSig === expectedHex || cleanedSig === expectedBase64;
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "vel_webhook",
    max: 120,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const rawText = await req.text().catch(() => "");
    if (!verifyWebhookAuth(req, rawText)) {
      return NextResponse.json({ success: false, error: "Invalid webhook signature" }, { status: 401 });
    }

    const raw = rawText ? JSON.parse(rawText) : null;
    if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) {
      return NextResponse.json({ success: true, ping: true });
    }

    const d = raw.data && typeof raw.data === "object" ? raw.data : raw;
    const awbCode = String(
      d.tracking_number || d.awb || d.awb_number || d.awb_code || ""
    ).trim() || undefined;
    const rawChannelOrderId = String(
      d.order_external_id || d.channel_order_id || d.order_display_id || ""
    ).trim();
    const channelOrderId = rawChannelOrderId.replace(/-R\d+$/i, "");
    const velOrderId = String(d.order_id || d.velocity_order_id || "").trim() || undefined;
    const velShipmentId = String(d.shipment_id || "").trim() || undefined;
    const statusText = String(
      d.status || d.current_status || d.shipment_status || ""
    ).trim() || undefined;
    const subStatus = String(d.sub_status || "").trim() || undefined;
    const courierName = String(
      d.carrier_name || d.courier_name || d.courier || ""
    ).trim() || undefined;

    const orders = await getOrdersAsync();
    const matched = orders.find(
      (o) =>
        (rawChannelOrderId && o.id.toUpperCase() === rawChannelOrderId.toUpperCase()) ||
        (channelOrderId && o.id.toUpperCase() === channelOrderId.toUpperCase()) ||
        (velOrderId && o.velocityOrderId && o.velocityOrderId.toUpperCase() === velOrderId.toUpperCase()) ||
        (velShipmentId &&
          o.velocityShipmentId &&
          o.velocityShipmentId.toUpperCase() === velShipmentId.toUpperCase()) ||
        (awbCode &&
          ((o.velocityAwbCode && o.velocityAwbCode.toUpperCase() === awbCode.toUpperCase()) ||
            (o.fulfillment.trackingNumber &&
              o.fulfillment.trackingNumber.toUpperCase() === awbCode.toUpperCase())))
    );

    if (!matched) {
      return NextResponse.json({
        success: true,
        matched: false,
        message: "Webhook received; no matching store order found.",
      });
    }

    let verifiedSnapshot = {
      velocityOrderId: velOrderId || matched.velocityOrderId,
      velocityShipmentId: velShipmentId || matched.velocityShipmentId,
      status: statusText,
      subStatus,
      awbCode,
      courierName,
    };

    const hasStaticSecret = Boolean((process.env.VELOCITY_WEBHOOK_SECRET || "").trim());
    const lookupAwb = awbCode || matched.velocityAwbCode || matched.fulfillment.trackingNumber;
    if (!hasStaticSecret && velocity.isConfigured() && lookupAwb) {
      const tracks = await velocity.trackAwbs([lookupAwb]).catch(() => []);
      const liveTr = tracks.find(
        (t) => t.awbCode.toUpperCase() === lookupAwb.toUpperCase()
      );
      if (liveTr) {
        verifiedSnapshot = {
          velocityOrderId: liveTr.orderId || verifiedSnapshot.velocityOrderId,
          velocityShipmentId: liveTr.shipmentId || verifiedSnapshot.velocityShipmentId,
          status: liveTr.status || verifiedSnapshot.status,
          subStatus: liveTr.subStatus || verifiedSnapshot.subStatus,
          awbCode: liveTr.awbCode || verifiedSnapshot.awbCode,
          courierName: liveTr.courierName || verifiedSnapshot.courierName,
        };
      }
    }

    const res = await applyVelocitySnapshotToOrder(matched, verifiedSnapshot, true);

    return NextResponse.json({
      success: true,
      matched: true,
      changed: res.changed,
      orderId: res.order.id,
      fulfillmentStatus: res.order.fulfillment.status,
      deliveryStatus: res.order.deliveryStatus,
    });
  } catch (error) {
    console.error("Velocity webhook error:", error);
    return NextResponse.json(
      { success: false, error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
