import { NextRequest, NextResponse } from "next/server";
import { getOrders, addOrder, updateOrderStatus, syncOrders, clearAllOrders } from "@/lib/data/orders-store";
import { incrementDiscountUsage } from "@/lib/data/discounts-store";
import { shiprocket } from "@/lib/shipping/shiprocket";

export async function GET() {
  try {
    const orders = getOrders();
    return NextResponse.json({
      success: true,
      orders,
      count: orders.length,
    });
  } catch (error) {
    console.error("Failed to fetch orders:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { contact, delivery, paymentMethod, items, subtotal, discount, total, discountCode, paymentDetails } = body;

    const orderId = `LIM-ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder = addOrder({
      id: orderId,
      createdAt: new Date().toISOString(),
      channel: "Online Store",
      deliveryStatus: "In transit",
      deliveryMethod: "Normal",
      referrer: "Instagram",
      customer: {
        firstName: delivery.firstName || "Customer",
        lastName: delivery.lastName || "",
        email: contact.email || "",
        phone: delivery.phone || "",
      },
      delivery: {
        country: delivery.country || "India",
        address: delivery.address || "",
        apartment: delivery.apartment || "",
        city: delivery.city || "",
        state: delivery.state || "",
        pinCode: delivery.pinCode || "",
      },
      payment: {
        method: paymentMethod || "razorpay",
        status: paymentDetails?.status || (paymentMethod === "razorpay" ? "Paid" : "Pending"),
        transactionId: paymentDetails?.transactionId || (paymentMethod === "razorpay" ? `pay_rzp_${Math.random().toString(36).substring(2, 10)}` : undefined),
      },
      fulfillment: {
        status: "Unfulfilled",
      },
      items: (items || []).map((it: any) => ({
        id: it.id || `${it.productId}-${it.variantId}`,
        productId: it.productId || "sync-controller",
        title: it.title || "LightinMotion Product",
        variantId: it.variantId || "standard",
        variantName: it.variantName || "Standard",
        price: it.price || 0,
        compareAtPrice: it.compareAtPrice,
        image: it.image || "/images/products/sync-controller-1.png",
        quantity: it.quantity || 1,
      })),
      subtotal: subtotal || total || 0,
      discount: discount || 0,
      discountCode: discountCode || undefined,
      shipping: 0,
      total: total || subtotal || 0,
    });

    if (discountCode) {
      incrementDiscountUsage(discountCode);
    }

    // Automatically push new order directly to Shiprocket logistics
    try {
      shiprocket.createOrder({
        orderId,
        customer: newOrder.customer,
        delivery: newOrder.delivery,
        items: newOrder.items,
        paymentMethod: newOrder.payment.method,
        subtotal: newOrder.subtotal,
        total: newOrder.total,
      }).then((res) => {
        if (res.success && res.shipmentId) {
          updateOrderStatus(orderId, {
            fulfillment: {
              status: "In Transit",
              trackingNumber: res.awbCode || `SR-SHP-${res.shipmentId}`,
              carrier: "Shiprocket Express",
              fulfilledAt: new Date().toISOString(),
            },
            notes: `Auto-dispatched to Shiprocket (ID: ${res.orderId}, Shipment: ${res.shipmentId})`,
          });
          console.log(`[SHIPROCKET AUTO-SYNC SUCCESS] [${orderId}] Shipment ID: ${res.shipmentId}`);
        }
      }).catch((e) => {
        console.warn(`[SHIPROCKET AUTO-SYNC NON-BLOCKING ERROR] [${orderId}]`, e);
      });
    } catch (e) {
      console.warn("[SHIPROCKET TRIGGER ERROR]", e);
    }

    console.log(`[NEW STORE ORDER PLACED] [${orderId}]`, {
      orderId,
      customer: `${delivery.firstName} ${delivery.lastName}`,
      email: contact.email,
      phone: delivery.phone,
      total,
      itemCount: items?.length || 0,
    });

    return NextResponse.json({
      success: true,
      orderId,
      order: newOrder,
      message: "Order placed successfully! Order logged in Admin portal.",
    });
  } catch (error) {
    console.error("Order processing error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process order. Please try again." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { orderId, fulfillmentStatus, paymentStatus, trackingNumber, carrier, notes } = body;

    if (!orderId) {
      return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
    }

    const updated = updateOrderStatus(orderId, {
      fulfillment: fulfillmentStatus
        ? {
            status: fulfillmentStatus,
            trackingNumber: trackingNumber || undefined,
            carrier: carrier || undefined,
            fulfilledAt: fulfillmentStatus === "Fulfilled" ? new Date().toISOString() : undefined,
          }
        : undefined,
      payment: paymentStatus ? { status: paymentStatus, method: "razorpay" } : undefined,
      notes,
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, order: updated });
  } catch (error) {
    console.error("Failed to update order:", error);
    return NextResponse.json({ success: false, error: "Failed to update order" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.clear === true) {
      clearAllOrders();
      return NextResponse.json({ success: true, count: 0, orders: [] });
    }
    if (Array.isArray(body.orders)) {
      const synced = syncOrders(body.orders);
      return NextResponse.json({ success: true, count: synced.length, orders: synced });
    }
    return NextResponse.json({ success: false, error: "Invalid orders payload" }, { status: 400 });
  } catch (error) {
    console.error("Failed to sync orders:", error);
    return NextResponse.json({ success: false, error: "Failed to sync orders" }, { status: 500 });
  }
}
