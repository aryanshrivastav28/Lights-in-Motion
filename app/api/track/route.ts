import { NextRequest, NextResponse } from "next/server";
import { getOrdersAsync, updateOrderStatusAsync, type StoreOrder } from "@/lib/data/orders-store";
import {
  createOrderViewToken,
  sanitizeOrderForCustomerView,
  verifyOrderViewToken,
} from "@/lib/security/order-token";
import { shiprocket } from "@/lib/shipping/shiprocket";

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
    const sr = await shiprocket.getOrderStatus(order.shiprocketOrderId);
    if (!sr.success) return order;

    const upper = (sr.status || "").toUpperCase();
    const hasAwb = Boolean(sr.awbCode);
    let nextFulfillment: StoreOrder["fulfillment"]["status"] = order.fulfillment.status;
    let nextDelivery: StoreOrder["deliveryStatus"] = order.deliveryStatus;

    if (upper.includes("CANCEL")) {
      nextFulfillment = "Cancelled";
      nextDelivery = "Cancelled";
    } else if (upper.includes("DELIVERED")) {
      nextFulfillment = "Delivered";
      nextDelivery = "Delivered";
    } else if (upper.includes("TRANSIT") || upper.includes("OUT FOR") || upper.includes("PICKED")) {
      nextFulfillment = "In Transit";
      nextDelivery = "In transit";
    } else if (hasAwb || upper.includes("AWB") || upper.includes("READY TO SHIP")) {
      nextFulfillment = "Fulfilled";
      nextDelivery = "Tracking added";
    }

    const changed =
      nextFulfillment !== order.fulfillment.status ||
      (sr.awbCode && sr.awbCode !== order.fulfillment.trackingNumber) ||
      nextDelivery !== order.deliveryStatus;

    if (!changed) return order;

    const updated = await updateOrderStatusAsync(order.id, {
      cancelled: nextFulfillment === "Cancelled",
      fulfillment: {
        ...order.fulfillment,
        status: nextFulfillment,
        trackingNumber: sr.awbCode || order.fulfillment.trackingNumber,
        carrier: sr.courierName || order.fulfillment.carrier,
      },
      deliveryStatus: nextDelivery,
    });
    return updated || order;
  } catch {
    return order;
  }
}

export async function GET(req: NextRequest) {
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
        inputDigits.length >= 6 &&
        orderDigits.length >= 6 &&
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
