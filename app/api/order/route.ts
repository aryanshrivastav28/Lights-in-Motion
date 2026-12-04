import { NextRequest, NextResponse } from "next/server";
import {
  getOrdersAsync,
  addOrderAsync,
  updateOrderStatusAsync,
  syncOrdersAsync,
  clearAllOrdersAsync,
} from "@/lib/data/orders-store";
import { incrementDiscountUsageAsync } from "@/lib/data/discounts-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import { sendOrderInvoiceEmails } from "@/lib/email/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const orders = await getOrdersAsync();
    return NextResponse.json({
      success: true,
      orders,
      count: orders.length,
      shiprocketConfigured: shiprocket.isConfigured(),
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

    const newOrder = await addOrderAsync({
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
        transactionId:
          paymentDetails?.transactionId ||
          (paymentMethod === "razorpay" ? `pay_rzp_${Math.random().toString(36).substring(2, 10)}` : undefined),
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
        image: it.image || "/logo.png",
        quantity: it.quantity || 1,
      })),
      subtotal: subtotal || total || 0,
      discount: discount || 0,
      discountCode: discountCode || undefined,
      shipping: 0,
      total: total || subtotal || 0,
    });

    if (discountCode) {
      await incrementDiscountUsageAsync(discountCode);
    }

    const shiprocketTask = async () => {
      try {
        const res = await shiprocket.createOrder({
          orderId,
          customer: newOrder.customer,
          delivery: newOrder.delivery,
          items: newOrder.items,
          paymentMethod: newOrder.payment.method,
          subtotal: newOrder.subtotal,
          discount: newOrder.discount,
          total: newOrder.total,
        });

        if (res.success && (res.shipmentId || res.orderId)) {
          const updated = await updateOrderStatusAsync(orderId, {
            fulfillment: {
              status: res.awbCode ? "In Transit" : "Unfulfilled",
              trackingNumber:
                res.awbCode || `SR-SHP-${res.shipmentId || res.orderId}`,
              carrier: "Shiprocket Logistics",
              fulfilledAt: res.awbCode ? new Date().toISOString() : undefined,
            },
            notes: `Published instantly to Shiprocket (Order ID: ${res.orderId}, Shipment ID: ${res.shipmentId})`,
          });
          return { ...res, updatedOrder: updated };
        }

        if (res.error) {
          await updateOrderStatusAsync(orderId, {
            notes: `Shiprocket auto-publish notice: ${res.error}`,
          });
        }
        return res;
      } catch (e: any) {
        console.warn(`[SHIPROCKET AUTO-SYNC ERROR] [${orderId}]`, e);
        return { success: false, error: e?.message || "Shiprocket trigger error" };
      }
    };

    const emailTask = async () => {
      try {
        return await sendOrderInvoiceEmails(newOrder);
      } catch (emailErr) {
        console.warn(`[INVOICE EMAIL WARNING] [${orderId}]`, emailErr);
        return { customerEmailSent: false, adminEmailSent: false, provider: "none" };
      }
    };

    const [srOutcome, emailSummary] = await Promise.all([shiprocketTask(), emailTask()]);
    const latestOrder = ("updatedOrder" in srOutcome && srOutcome.updatedOrder) || newOrder;

    return NextResponse.json({
      success: true,
      orderId,
      order: latestOrder,
      shiprocketPublished: Boolean(srOutcome?.success),
      shiprocketOrderId: srOutcome && "orderId" in srOutcome ? srOutcome.orderId : undefined,
      shiprocketShipmentId:
        srOutcome && "shipmentId" in srOutcome ? srOutcome.shipmentId : undefined,
      shiprocketError: srOutcome?.success ? undefined : srOutcome?.error,
      customerEmailSent: emailSummary.customerEmailSent,
      adminEmailSent: emailSummary.adminEmailSent,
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

    const updated = await updateOrderStatusAsync(orderId, {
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
      await clearAllOrdersAsync();
      return NextResponse.json({ success: true, count: 0, orders: [] });
    }
    if (Array.isArray(body.orders)) {
      const synced = await syncOrdersAsync(body.orders);
      return NextResponse.json({ success: true, count: synced.length, orders: synced });
    }
    return NextResponse.json({ success: false, error: "Invalid orders payload" }, { status: 400 });
  } catch (error) {
    console.error("Failed to sync orders:", error);
    return NextResponse.json({ success: false, error: "Failed to sync orders" }, { status: 500 });
  }
}
