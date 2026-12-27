import { NextRequest, NextResponse } from "next/server";
import { getOrdersAsync, type StoreOrder } from "@/lib/data/orders-store";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  createOrderViewToken,
  sanitizeOrderForCustomerView,
  verifyOrderViewToken,
} from "@/lib/security/order-token";
import { shiprocket } from "@/lib/shipping/shiprocket";
import { applyShiprocketSnapshotToOrder } from "@/lib/shipping/shiprocket-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function findMatchingOrder(orders: StoreOrder[], rawId: string): StoreOrder | undefined {
  const cleaned = rawId.trim();
  const normalizedUpper = cleaned.toUpperCase();
  const numericOnly = cleaned.replace(/^#/, "");

  return orders.find(
    (o) =>
      o.id.toUpperCase() === normalizedUpper ||
      String(o.orderNumber) === numericOnly ||
      (o.fulfillment.trackingNumber &&
        o.fulfillment.trackingNumber.toUpperCase() === normalizedUpper)
  );
}

async function refreshLiveShiprocketIfNeeded(order: StoreOrder): Promise<StoreOrder> {
  if (
    order.cancelled ||
    order.fulfillment.status === "Cancelled" ||
    order.fulfillment.status === "Delivered" ||
    !order.shiprocketOrderId
  ) {
    return order;
  }

  try {
    if (order.shiprocketOrderId) {
      const sr = await shiprocket.getOrderStatus(order.shiprocketOrderId);
      if (sr.success) {
        const res = await applyShiprocketSnapshotToOrder(
          order,
          {
            shiprocketOrderId: order.shiprocketOrderId,
            shipmentId: sr.shipmentId,
            status: sr.status,
            awbCode: sr.awbCode,
            courierName: sr.courierName,
          },
          false
        );
        return res.order;
      }
    } else {
      const list = await shiprocket.listRecentOrders(40);
      const matched = list.find(
        (r) => r.channelOrderId.toUpperCase() === order.id.toUpperCase()
      );
      if (matched) {
        const res = await applyShiprocketSnapshotToOrder(order, matched, false);
        return res.order;
      }
    }
    return order;
  } catch {
    return order;
  }
}

export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "track_get",
    max: 40,
    windowMs: 10 * 60 * 1000,
  });
  if (limited) return limited;
  try {
    const rawId = req.nextUrl.searchParams.get("id");
    const key = req.nextUrl.searchParams.get("key");
    if (!rawId || !key) {
      return NextResponse.json(
        { success: false, error: "Order ID and verification key are required." },
        { status: 400 }
      );
    }

    const orders = await getOrdersAsync();
    const matched = findMatchingOrder(orders, rawId);
    if (!matched || !verifyOrderViewToken(matched, key)) {
      return NextResponse.json(
        { success: false, error: "Order not found or verification expired." },
        { status: 404 }
      );
    }

    const liveOrder = await refreshLiveShiprocketIfNeeded(matched);

    return NextResponse.json(
      {
        success: true,
        order: sanitizeOrderForCustomerView(liveOrder),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Live tracking GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load live order details." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "track_post",
    max: 15,
    windowMs: 10 * 60 * 1000,
  });
  if (limited) return limited;
  try {
    const body = await req.json();
    const rawOrderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
    const rawContact = typeof body?.contact === "string" ? body.contact.trim() : "";
    const providedKey = typeof body?.key === "string" ? body.key.trim() : "";

    if (!rawOrderId || rawOrderId.length < 3) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid Order Number (e.g. 1004 or LIM-ORD-...) or Tracking AWB." },
        { status: 400 }
      );
    }

    const orders = await getOrdersAsync();
    const matched = findMatchingOrder(orders, rawOrderId);
    if (!matched) {
      return NextResponse.json(
        { success: false, error: "No matching order found. Please check your Order Number (e.g. 1004)." },
        { status: 404 }
      );
    }

    const tokenValid = providedKey && verifyOrderViewToken(matched, providedKey);
    const matchesAwb =
      Boolean(matched.fulfillment.trackingNumber) &&
      matched.fulfillment.trackingNumber!.toUpperCase() === rawOrderId.toUpperCase();

    let contactVerified = false;
    if (rawContact) {
      const cleanEmail = rawContact.toLowerCase();
      const orderEmail = (matched.customer.email || "").trim().toLowerCase();
      const inputDigits = rawContact.replace(/\D/g, "");
      const orderDigits = (matched.customer.phone || "").replace(/\D/g, "");

      if (orderEmail && cleanEmail === orderEmail) {
        contactVerified = true;
      } else if (
        inputDigits.length >= 8 &&
        orderDigits.length >= 8 &&
        orderDigits.endsWith(inputDigits.slice(-10))
      ) {
        contactVerified = true;
      }
    }

    if (!tokenValid && !matchesAwb && !contactVerified) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter the Email or Phone Number used when placing this order.",
        },
        { status: 403 }
      );
    }

    const liveOrder = await refreshLiveShiprocketIfNeeded(matched);
    const accessKey = createOrderViewToken(liveOrder);

    return NextResponse.json({
      success: true,
      key: accessKey,
      redirectUrl: `/orders/${encodeURIComponent(liveOrder.id)}?key=${accessKey}`,
      order: sanitizeOrderForCustomerView(liveOrder),
    });
  } catch (error) {
    console.error("Tracking lookup error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to query live tracking status at this moment." },
      { status: 500 }
    );
  }
}
