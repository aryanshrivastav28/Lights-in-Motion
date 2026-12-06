import { NextRequest, NextResponse } from "next/server";
import {
  getOrdersAsync,
  addOrderAsync,
  updateOrderStatusAsync,
  editOrderAsync,
  cancelOrdersAsync,
  syncOrdersAsync,
  clearAllOrdersAsync,
  type StoreOrder,
} from "@/lib/data/orders-store";
import { incrementDiscountUsageAsync } from "@/lib/data/discounts-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import {
  sendOrderInvoiceEmails,
  sendOrderInvoiceToCustomer,
  sendOrderShippingUpdateEmail,
} from "@/lib/email/mailer";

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
    const {
      contact,
      delivery,
      paymentMethod,
      items,
      subtotal,
      discount,
      total,
      discountCode,
      paymentDetails,
    } = body;

    const orderId = `LIM-ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder = await addOrderAsync({
      id: orderId,
      createdAt: new Date().toISOString(),
      channel: "Online Store",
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
          (paymentMethod === "razorpay"
            ? `pay_rzp_${Math.random().toString(36).substring(2, 10)}`
            : undefined),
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
          const hasAwb = Boolean(res.awbCode);
          const updated = await updateOrderStatusAsync(orderId, {
            shiprocketOrderId: res.orderId,
            shiprocketShipmentId: res.shipmentId,
            fulfillment: {
              status: hasAwb ? "In Transit" : "Unfulfilled",
              trackingNumber: res.awbCode || undefined,
              carrier: hasAwb ? "Shiprocket Logistics" : undefined,
              fulfilledAt: hasAwb ? new Date().toISOString() : undefined,
            },
            deliveryStatus: hasAwb ? "In transit" : undefined,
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
    const {
      action,
      orderId,
      orderIds,
      fulfillmentStatus,
      deliveryStatus,
      paymentStatus,
      trackingNumber,
      carrier,
      notes,
    } = body;

    if (action === "cancel") {
      const targetIds: string[] = Array.isArray(orderIds)
        ? orderIds
        : orderId
          ? [String(orderId)]
          : [];

      if (targetIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "Select at least one order to cancel." },
          { status: 400 }
        );
      }

      const { cancelledOrders, orders } = await cancelOrdersAsync(targetIds);

      // Best-effort cancellation on Shiprocket for orders pushed there
      const srIds = cancelledOrders
        .map((o) => o.shiprocketOrderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      if (srIds.length > 0) {
        await shiprocket.cancelOrder(srIds).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        cancelledCount: cancelledOrders.length,
        orders,
      });
    }

    if (action === "sendInvoice") {
      if (!orderId) {
        return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
      }
      const allOrders = await getOrdersAsync();
      const targetOrder = allOrders.find((o) => o.id === orderId);
      if (!targetOrder) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }

      const emailRes = await sendOrderInvoiceToCustomer(targetOrder);
      let latestResult = null;
      if (emailRes.delivered) {
        latestResult = await editOrderAsync(orderId, {
          timelineEvent: {
            message: `Invoice emailed to ${targetOrder.customer.email} (via ${emailRes.provider})`,
            author: "Email Automation",
            type: "system",
          },
        });
      }

      return NextResponse.json({
        success: emailRes.delivered,
        delivered: emailRes.delivered,
        provider: emailRes.provider,
        error: emailRes.error,
        order: latestResult?.order || targetOrder,
        orders: latestResult?.orders,
      });
    }

    if (action === "syncShiprocket") {
      const currentOrders = await getOrdersAsync();
      let updatedCount = 0;
      for (const order of currentOrders) {
        if (order.cancelled || order.fulfillment.status === "Cancelled") continue;
        if (!order.shiprocketOrderId) continue;

        const sr = await shiprocket.getOrderStatus(order.shiprocketOrderId);
        if (!sr.success) continue;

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
        } else {
          nextFulfillment = "Unfulfilled";
          nextDelivery = undefined;
        }

        const updatedOrder = await updateOrderStatusAsync(order.id, {
          cancelled: nextFulfillment === "Cancelled",
          fulfillment: {
            ...order.fulfillment,
            status: nextFulfillment,
            trackingNumber: sr.awbCode || order.fulfillment.trackingNumber,
            carrier: sr.courierName || order.fulfillment.carrier,
          },
          deliveryStatus: nextDelivery,
        });
        updatedCount += 1;

        const statusChangedToShipped =
          updatedOrder &&
          (nextFulfillment === "Fulfilled" ||
            nextFulfillment === "In Transit" ||
            nextFulfillment === "Delivered") &&
          (nextFulfillment !== order.fulfillment.status ||
            (sr.awbCode && sr.awbCode !== order.fulfillment.trackingNumber));
        if (statusChangedToShipped && updatedOrder) {
          await sendOrderShippingUpdateEmail(updatedOrder).catch(() => {});
        }
      }

      const freshOrders = await getOrdersAsync();
      return NextResponse.json({
        success: true,
        updatedCount,
        orders: freshOrders,
      });
    }

    if (!orderId) {
      return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
    }

    if (action === "editOrder" || action === "addComment" || action === "restock" || action === "return") {
      const result = await editOrderAsync(orderId, {
        items: body.items,
        discount: body.discount,
        discountCode: body.discountCode,
        shipping: body.shipping,
        shippingLabel: body.shippingLabel,
        shippingFees: body.shippingFees,
        paidAmount: body.paidAmount,
        customer: body.customer,
        delivery: body.delivery,
        payment: body.payment,
        fulfillment: body.fulfillment,
        deliveryStatus: body.deliveryStatus,
        deliveryMethod: body.deliveryMethod,
        notes: body.notes,
        tags: body.tags,
        reason: body.reason,
        timelineEvent: body.timelineEvent,
      });

      if (!result) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }

      return NextResponse.json({
        success: true,
        order: result.order,
        orders: result.orders,
      });
    }

    const updated = await updateOrderStatusAsync(orderId, {
      fulfillment: fulfillmentStatus
        ? {
            status: fulfillmentStatus,
            trackingNumber: trackingNumber || undefined,
            carrier: carrier || undefined,
            fulfilledAt:
              fulfillmentStatus === "Fulfilled" || fulfillmentStatus === "Delivered"
                ? new Date().toISOString()
                : undefined,
          }
        : undefined,
      deliveryStatus:
        deliveryStatus !== undefined
          ? deliveryStatus
          : fulfillmentStatus === "Fulfilled"
            ? "Tracking added"
            : fulfillmentStatus === "Delivered"
              ? "Delivered"
              : undefined,
      payment: paymentStatus ? { status: paymentStatus, method: "razorpay" } : undefined,
      notes,
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    let emailNotification: { delivered: boolean; provider: string; error?: string } | undefined;
    if (
      body.notifyCustomer !== false &&
      (fulfillmentStatus === "Fulfilled" ||
        fulfillmentStatus === "In Transit" ||
        fulfillmentStatus === "Delivered" ||
        Boolean(trackingNumber))
    ) {
      emailNotification = await sendOrderShippingUpdateEmail(updated);
      if (emailNotification.delivered) {
        await editOrderAsync(orderId, {
          timelineEvent: {
            message: `Shipping update emailed to ${updated.customer.email} (via ${emailNotification.provider})`,
            author: "Email Automation",
            type: "fulfillment",
          },
        }).catch(() => {});
      }
    }

    return NextResponse.json({ success: true, order: updated, emailNotification });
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
