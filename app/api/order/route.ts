import { NextRequest, NextResponse } from "next/server";
import {
  getOrdersAsync,
  addOrderAsync,
  updateOrderStatusAsync,
  editOrderAsync,
  cancelOrdersAsync,
  deleteOrdersAsync,
  syncOrdersAsync,
  clearAllOrdersAsync,
  type StoreOrder,
} from "@/lib/data/orders-store";
import { incrementDiscountUsageAsync } from "@/lib/data/discounts-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import {
  buildOrderConfirmationEmailData,
  buildOrderShippingEmailData,
  sendOrderInvoiceEmails,
  sendOrderInvoiceToCustomer,
  sendOrderShippingUpdateEmail,
} from "@/lib/email/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const orders = await getOrdersAsync();
    const previewOrderId = req.nextUrl.searchParams.get("previewOrderId");
    if (previewOrderId) {
      const target = orders.find((o) => o.id === previewOrderId);
      if (!target) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }
      const kind = req.nextUrl.searchParams.get("kind") === "shipping" ? "shipping" : "confirmation";
      const preview =
        kind === "shipping"
          ? buildOrderShippingEmailData(target)
          : buildOrderConfirmationEmailData(target);
      return NextResponse.json({ success: true, preview, kind });
    }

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
          orderDate: newOrder.createdAt,
          customer: newOrder.customer,
          delivery: newOrder.delivery,
          items: newOrder.items,
          paymentMethod: newOrder.payment.method,
          paymentStatus: newOrder.payment.status,
          subtotal: newOrder.subtotal,
          discount: newOrder.discount,
          shipping: newOrder.shipping,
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
        const preview = buildOrderConfirmationEmailData(newOrder);
        return {
          customerEmailSent: false,
          adminEmailSent: false,
          provider: "none",
          subject: preview.subject,
          html: preview.html,
          error: (emailErr as Error)?.message,
        };
      }
    };

    const [srOutcome, emailSummary] = await Promise.all([shiprocketTask(), emailTask()]);
    let latestOrder = ("updatedOrder" in srOutcome && srOutcome.updatedOrder) || newOrder;

    if (newOrder.customer?.email && newOrder.customer.email.includes("@")) {
      const custName = `${newOrder.customer.firstName} ${newOrder.customer.lastName || ""}`.trim();
      const logged = await editOrderAsync(orderId, {
        timelineEvent: {
          message: emailSummary.customerEmailSent
            ? `Order confirmation email was sent to ${custName} (${newOrder.customer.email}).`
            : `Order confirmation email failed for ${custName} (${newOrder.customer.email}).`,
          author: "Email Automation",
          type: "email",
          emailLog: {
            kind: "confirmation",
            subject: emailSummary.subject,
            to: newOrder.customer.email,
            status: emailSummary.customerEmailSent ? "Delivered" : "Failed",
            provider: emailSummary.provider,
            error: emailSummary.error,
            html: emailSummary.html,
          },
        },
      }).catch(() => null);
      if (logged?.order) {
        latestOrder = logged.order;
      }
    }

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

    if (action === "delete") {
      const targetIds: string[] = Array.isArray(orderIds)
        ? orderIds
        : orderId
          ? [String(orderId)]
          : [];

      if (targetIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "Select at least one order to delete." },
          { status: 400 }
        );
      }

      const { deletedOrders, orders } = await deleteOrdersAsync(targetIds);

      const srIds = deletedOrders
        .filter((o) => !o.cancelled)
        .map((o) => o.shiprocketOrderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      if (srIds.length > 0) {
        await shiprocket.cancelOrder(srIds).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        deletedCount: deletedOrders.length,
        orders,
      });
    }

    if (action === "sendInvoice" || action === "resendEmail") {
      if (!orderId) {
        return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
      }
      const allOrders = await getOrdersAsync();
      const targetOrder = allOrders.find((o) => o.id === orderId);
      if (!targetOrder) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }

      const emailKind: "confirmation" | "invoice" | "shipping" =
        body.kind === "shipping"
          ? "shipping"
          : body.kind === "confirmation"
            ? "confirmation"
            : "invoice";

      const emailRes =
        emailKind === "shipping"
          ? await sendOrderShippingUpdateEmail(targetOrder)
          : await sendOrderInvoiceToCustomer(targetOrder);

      const custName = `${targetOrder.customer.firstName} ${targetOrder.customer.lastName || ""}`.trim();
      const labelPrefix =
        emailKind === "shipping"
          ? "Shipping confirmation email"
          : emailKind === "confirmation"
            ? "Order confirmation email"
            : "Order invoice email";

      const latestResult = await editOrderAsync(orderId, {
        timelineEvent: {
          message: emailRes.delivered
            ? `${labelPrefix} was sent to ${custName} (${targetOrder.customer.email}).`
            : `${labelPrefix} failed for ${custName} (${targetOrder.customer.email}).`,
          author: "Email Automation",
          type: "email",
          emailLog: {
            kind: emailKind,
            subject: emailRes.subject,
            to: targetOrder.customer.email,
            status: emailRes.delivered ? "Delivered" : "Failed",
            provider: emailRes.provider,
            error: emailRes.error,
            html: emailRes.html,
          },
        },
      });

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
          const srMail = await sendOrderShippingUpdateEmail(updatedOrder).catch(() => null);
          if (srMail && updatedOrder.customer?.email) {
            const custName = `${updatedOrder.customer.firstName} ${updatedOrder.customer.lastName || ""}`.trim();
            await editOrderAsync(order.id, {
              timelineEvent: {
                message: srMail.delivered
                  ? `Shipping confirmation email was sent to ${custName} (${updatedOrder.customer.email}).`
                  : `Shipping confirmation email failed for ${custName} (${updatedOrder.customer.email}).`,
                author: "Email Automation",
                type: "email",
                emailLog: {
                  kind: "shipping",
                  subject: srMail.subject,
                  to: updatedOrder.customer.email,
                  status: srMail.delivered ? "Delivered" : "Failed",
                  provider: srMail.provider,
                  error: srMail.error,
                  html: srMail.html,
                },
              },
            }).catch(() => {});
          }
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

      let finalResult = result;
      let shiprocketSync:
        | { attempted: boolean; synced: boolean; error?: string }
        | undefined;

      const hasOrderFieldChanges =
        body.items !== undefined ||
        body.discount !== undefined ||
        body.shipping !== undefined ||
        body.shippingFees !== undefined ||
        body.customer !== undefined ||
        body.delivery !== undefined ||
        body.payment !== undefined;

      if (
        action === "editOrder" &&
        hasOrderFieldChanges &&
        result.order.shiprocketOrderId &&
        !result.order.cancelled
      ) {
        const srUpdate = await shiprocket.updateOrder({
          orderId: result.order.id,
          orderDate: result.order.createdAt,
          customer: result.order.customer,
          delivery: result.order.delivery,
          items: result.order.items,
          paymentMethod: result.order.payment.method,
          paymentStatus: result.order.payment.status,
          subtotal: result.order.subtotal,
          discount: result.order.discount,
          shipping: result.order.shipping,
          total: result.order.total,
        });

        shiprocketSync = {
          attempted: true,
          synced: srUpdate.success,
          error: srUpdate.error,
        };

        const loggedSync = await editOrderAsync(orderId, {
          timelineEvent: {
            message: srUpdate.success
              ? `Synced updated order total (₹${result.order.total.toLocaleString("en-IN")}) and details to Shiprocket (#${result.order.shiprocketOrderId}).`
              : `Saved in store, but Shiprocket update returned: ${srUpdate.error || "Unable to update"}`,
            author: "Shiprocket Sync",
            type: "fulfillment",
          },
        }).catch(() => null);

        if (loggedSync) {
          finalResult = loggedSync;
        }
      }

      return NextResponse.json({
        success: true,
        order: finalResult.order,
        orders: finalResult.orders,
        shiprocketSync,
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

    let finalOrder = updated;
    let emailNotification: { delivered: boolean; provider: string; error?: string } | undefined;
    if (
      body.notifyCustomer !== false &&
      (fulfillmentStatus === "Fulfilled" ||
        fulfillmentStatus === "In Transit" ||
        fulfillmentStatus === "Delivered" ||
        Boolean(trackingNumber))
    ) {
      const shipMail = await sendOrderShippingUpdateEmail(updated);
      emailNotification = {
        delivered: shipMail.delivered,
        provider: shipMail.provider,
        error: shipMail.error,
      };
      if (updated.customer?.email) {
        const custName = `${updated.customer.firstName} ${updated.customer.lastName || ""}`.trim();
        const logged = await editOrderAsync(orderId, {
          timelineEvent: {
            message: shipMail.delivered
              ? `Shipping confirmation email was sent to ${custName} (${updated.customer.email}).`
              : `Shipping confirmation email failed for ${custName} (${updated.customer.email}).`,
            author: "Email Automation",
            type: "email",
            emailLog: {
              kind: "shipping",
              subject: shipMail.subject,
              to: updated.customer.email,
              status: shipMail.delivered ? "Delivered" : "Failed",
              provider: shipMail.provider,
              error: shipMail.error,
              html: shipMail.html,
            },
          },
        }).catch(() => null);
        if (logged?.order) {
          finalOrder = logged.order;
        }
      }
    }

    return NextResponse.json({ success: true, order: finalOrder, emailNotification });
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
