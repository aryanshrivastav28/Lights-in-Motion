import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/admin-auth";
import { computeVerifiedCheckoutPricing } from "@/lib/security/checkout-pricing";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { fetchRazorpayOrderById, verifyPaymentSignature } from "@/lib/payments/razorpay";
import {
  getOrdersAsync,
  addOrderAsync,
  updateOrderStatusAsync,
  editOrderAsync,
  cancelOrdersAsync,
  restoreOrdersAsync,
  deleteOrdersAsync,
  syncOrdersAsync,
  clearAllOrdersAsync,
  type StoreOrder,
} from "@/lib/data/orders-store";
import { incrementDiscountUsageAsync } from "@/lib/data/discounts-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import { syncOrdersWithShiprocket } from "@/lib/shipping/shiprocket-sync";
import { velocity } from "@/lib/shipping/velocity";
import { syncOrdersWithVelocity } from "@/lib/shipping/velocity-sync";
import {
  buildOrderConfirmationEmailData,
  buildOrderShippingEmailData,
  sendOrderInvoiceEmails,
  sendOrderInvoiceToCustomer,
  sendOrderShippingUpdateEmail,
  sendOrderCancellationEmail,
} from "@/lib/email/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const syncRequested = req.nextUrl.searchParams.get("sync") === "1";
    const forceSync = req.nextUrl.searchParams.get("force") === "1";

    let orders: StoreOrder[];
    let syncedCount = 0;

    if (syncRequested && (shiprocket.isConfigured() || velocity.isConfigured())) {
      const syncOutcome = await Promise.race([
        (async () => {
          const [srRes, velRes] = await Promise.all([
            shiprocket.isConfigured()
              ? syncOrdersWithShiprocket({ force: forceSync, sendEmails: true })
              : Promise.resolve({ updatedCount: 0, orders: null as StoreOrder[] | null }),
            velocity.isConfigured()
              ? syncOrdersWithVelocity({ force: forceSync, sendEmails: true })
              : Promise.resolve({ updatedCount: 0, orders: null as StoreOrder[] | null }),
          ]);
          const combinedCount = (srRes.updatedCount || 0) + (velRes.updatedCount || 0);
          const fresh = await getOrdersAsync();
          return { updatedCount: combinedCount, orders: fresh };
        })(),
        new Promise<{ updatedCount: number; orders: StoreOrder[] | null }>((resolve) =>
          setTimeout(() => resolve({ updatedCount: 0, orders: null }), 4500)
        ),
      ]);
      syncedCount = syncOutcome.updatedCount;
      orders = syncOutcome.orders ?? (await getOrdersAsync());
    } else {
      orders = await getOrdersAsync();
    }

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

    return NextResponse.json(
      {
        success: true,
        orders,
        count: orders.length,
        syncedCount,
        shiprocketConfigured: shiprocket.isConfigured(),
        velocityConfigured: velocity.isConfigured(),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Failed to fetch orders:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "order_create",
    max: 12,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await req.json();
    const {
      contact,
      delivery,
      paymentMethod,
      items,
      discountCode,
      paymentDetails,
    } = body;

    const cleanFirstName = String(delivery?.firstName || "").trim();
    const cleanAddress = String(delivery?.address || "").trim();
    const cleanCity = String(delivery?.city || "").trim();
    const cleanState = String(delivery?.state || "").trim();
    const cleanPinCode = String(delivery?.pinCode || "").trim();
    const cleanPhone = String(delivery?.phone || "").trim();
    const cleanEmail = String(contact?.email || "").trim();

    if (!cleanFirstName || !cleanAddress || !cleanCity || !cleanPinCode || !cleanPhone || !cleanEmail.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Valid contact and delivery details are required." },
        { status: 400 }
      );
    }

    const pricing = await computeVerifiedCheckoutPricing(items, discountCode);
    if (!pricing.ok) {
      return NextResponse.json(
        { success: false, error: pricing.error },
        { status: pricing.status }
      );
    }

    const verifiedMethod: "cod" | "razorpay" =
      paymentMethod === "razorpay" ? "razorpay" : "cod";

    let verifiedPaymentStatus: "Paid" | "Pending" = "Pending";
    let verifiedTransactionId: string | undefined;

    if (verifiedMethod === "razorpay") {
      const razorpayOrderId = String(paymentDetails?.razorpayOrderId || "").trim();
      const razorpayPaymentId = String(paymentDetails?.transactionId || "").trim();
      const razorpaySignature = String(paymentDetails?.razorpaySignature || "").trim();

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return NextResponse.json(
          { success: false, error: "Missing Razorpay payment verification details." },
          { status: 400 }
        );
      }

      const signatureOk = verifyPaymentSignature({
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
      if (!signatureOk) {
        return NextResponse.json(
          { success: false, error: "Razorpay payment signature verification failed." },
          { status: 400 }
        );
      }

      const existingOrders = await getOrdersAsync();
      if (existingOrders.some((o) => o.payment?.transactionId === razorpayPaymentId)) {
        return NextResponse.json(
          { success: false, error: "This Razorpay payment has already been recorded." },
          { status: 409 }
        );
      }

      const rzpOrder = await fetchRazorpayOrderById(razorpayOrderId);
      const expectedPaisa = Math.round(pricing.total * 100);
      if (!rzpOrder || Number(rzpOrder.amount) < expectedPaisa) {
        return NextResponse.json(
          { success: false, error: "Razorpay payment amount does not match verified order total." },
          { status: 400 }
        );
      }

      verifiedPaymentStatus = "Paid";
      verifiedTransactionId = razorpayPaymentId;
    }

    const orderId = `LIM-ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder = await addOrderAsync({
      id: orderId,
      createdAt: new Date().toISOString(),
      channel: "Online Store",
      deliveryMethod: "Normal",
      referrer: "Instagram",
      customer: {
        firstName: cleanFirstName,
        lastName: String(delivery?.lastName || "").trim(),
        email: cleanEmail,
        phone: cleanPhone,
      },
      delivery: {
        country: String(delivery?.country || "India").trim() || "India",
        address: cleanAddress,
        apartment: String(delivery?.apartment || "").trim(),
        city: cleanCity,
        state: cleanState,
        pinCode: cleanPinCode,
      },
      payment: {
        method: verifiedMethod,
        status: verifiedPaymentStatus,
        transactionId: verifiedTransactionId,
      },
      fulfillment: {
        status: "Unfulfilled",
      },
      items: pricing.items,
      subtotal: pricing.subtotal,
      discount: pricing.discount,
      discountCode: pricing.discountCode,
      shipping: pricing.shipping,
      total: pricing.total,
    });

    if (pricing.discountCode) {
      await incrementDiscountUsageAsync(pricing.discountCode);
    }

    const carrierPayload = {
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
    };

    const shiprocketTask = async () => {
      try {
        return await shiprocket.createOrder(carrierPayload);
      } catch (e: any) {
        console.warn(`[SHIPROCKET AUTO-SYNC ERROR] [${orderId}]`, e);
        return { success: false, error: e?.message || "Shiprocket trigger error" } as Awaited<
          ReturnType<typeof shiprocket.createOrder>
        >;
      }
    };

    const velocityTask = async () => {
      if (!velocity.isConfigured()) {
        return { success: false, skipped: true as const };
      }
      try {
        return await velocity.createOrder(carrierPayload);
      } catch (e: any) {
        console.warn(`[VELOCITY AUTO-SYNC ERROR] [${orderId}]`, e);
        return { success: false, error: e?.message || "Velocity trigger error" } as Awaited<
          ReturnType<typeof velocity.createOrder>
        >;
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

    const [srOutcome, velOutcome, emailSummary] = await Promise.all([
      shiprocketTask(),
      velocityTask(),
      emailTask(),
    ]);

    const srHasAwb = Boolean(srOutcome.success && srOutcome.awbCode);
    const velSuccess = Boolean(velOutcome.success && !("skipped" in velOutcome));
    const velData = velSuccess ? (velOutcome as Awaited<ReturnType<typeof velocity.createOrder>>) : null;
    const velHasAwb = Boolean(velData?.awbCode);

    const statusNotices = [
      srOutcome.success && (srOutcome.shipmentId || srOutcome.orderId)
        ? `Published instantly to Shiprocket (Order ID: ${srOutcome.orderId}, Shipment ID: ${srOutcome.shipmentId})`
        : srOutcome.error
          ? `Shiprocket auto-publish notice: ${srOutcome.error}`
          : null,
      velData && (velData.shipmentId || velData.orderId)
        ? `Velocity Shipping (Order ID: ${velData.orderId || "-"}, Shipment ID: ${velData.shipmentId || "-"})`
        : !("skipped" in velOutcome) && velOutcome.error
          ? `Velocity auto-publish notice: ${velOutcome.error}`
          : null,
    ].filter(Boolean);

    const activeAwb = srOutcome.awbCode || velData?.awbCode;
    const activeCarrier = srHasAwb
      ? "Shiprocket Logistics"
      : velHasAwb
        ? "Velocity Shipping"
        : undefined;

    let latestOrder =
      (await updateOrderStatusAsync(orderId, {
        ...(srOutcome.success && (srOutcome.shipmentId || srOutcome.orderId)
          ? {
              shiprocketOrderId: srOutcome.orderId,
              shiprocketShipmentId: srOutcome.shipmentId,
            }
          : {}),
        ...(velData && (velData.shipmentId || velData.orderId)
          ? {
              velocityOrderId: velData.orderId,
              velocityShipmentId: velData.shipmentId,
              velocityAwbCode: velData.awbCode,
              velocityWarehouseId: velData.warehouseId,
            }
          : {}),
        ...(activeAwb
          ? {
              fulfillment: {
                status: "In Transit" as const,
                trackingNumber: activeAwb,
                carrier: activeCarrier,
                fulfilledAt: new Date().toISOString(),
              },
              deliveryStatus: "In transit" as const,
            }
          : {}),
        ...(statusNotices.length > 0 ? { notes: statusNotices.join(" | ") } : {}),
      })) || newOrder;

    if (velData && (velData.shipmentId || velData.orderId)) {
      const loggedVel = await editOrderAsync(orderId, {
        timelineEvent: {
          message: `Published to Velocity Shipping (Order ID: ${velData.orderId || "-"}, Shipment ID: ${velData.shipmentId || "-"})`,
          detail: velData.awbCode ? `AWB: ${velData.awbCode}` : undefined,
          author: "Velocity Sync",
          type: "fulfillment",
        },
      }).catch(() => null);
      if (loggedVel?.order) latestOrder = loggedVel.order;
    } else if (!("skipped" in velOutcome) && velOutcome.error) {
      const loggedVelErr = await editOrderAsync(orderId, {
        timelineEvent: {
          message: `Velocity auto-publish notice: ${velOutcome.error}`,
          author: "Velocity Sync",
          type: "fulfillment",
        },
      }).catch(() => null);
      if (loggedVelErr?.order) latestOrder = loggedVelErr.order;
    }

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
      velocityPublished: Boolean(velOutcome?.success),
      velocityOrderId: velOutcome && "orderId" in velOutcome ? velOutcome.orderId : undefined,
      velocityShipmentId:
        velOutcome && "shipmentId" in velOutcome ? velOutcome.shipmentId : undefined,
      velocityError:
        velOutcome && !velOutcome.success && "error" in velOutcome
          ? velOutcome.error
          : undefined,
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
  const denied = requireAdmin(req);
  if (denied) return denied;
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

      // Best-effort cancellation on Shiprocket & Velocity for orders pushed there
      const srIds = cancelledOrders
        .map((o) => o.shiprocketOrderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      const velAwbs = cancelledOrders
        .map((o) => o.velocityAwbCode || (o.velocityOrderId ? o.fulfillment?.trackingNumber : undefined))
        .filter((a): a is string => Boolean(a));
      const velOrderIds = cancelledOrders
        .map((o) => o.velocityOrderId)
        .filter((id): id is string => Boolean(id));

      await Promise.all([
        srIds.length > 0 ? shiprocket.cancelOrder(srIds).catch(() => {}) : Promise.resolve(),
        velAwbs.length > 0 || velOrderIds.length > 0
          ? velocity.cancelOrder({ awbs: velAwbs, orderIds: velOrderIds }).catch(() => {})
          : Promise.resolve(),
      ]);

      let cancellationEmailsSent = 0;
      for (const ord of cancelledOrders) {
        const custName = `${ord.customer.firstName} ${ord.customer.lastName || ""}`.trim();
        await editOrderAsync(ord.id, {
          timelineEvent: {
            message: `Order #${ord.orderNumber} was cancelled by Admin`,
            author: "Admin Staff",
            type: "system",
          },
        }).catch(() => null);

        if (ord.customer?.email && ord.customer.email.includes("@")) {
          const mailRes = await sendOrderCancellationEmail(ord).catch(() => null);
          if (mailRes) {
            if (mailRes.delivered) cancellationEmailsSent += 1;
            await editOrderAsync(ord.id, {
              timelineEvent: {
                message: mailRes.delivered
                  ? `Order cancellation email was sent to ${custName} (${ord.customer.email}).`
                  : `Order cancellation email failed for ${custName} (${ord.customer.email}).`,
                author: "Email Automation",
                type: "email",
                emailLog: {
                  kind: "cancellation",
                  subject: mailRes.subject,
                  to: ord.customer.email,
                  status: mailRes.delivered ? "Delivered" : "Failed",
                  provider: mailRes.provider,
                  error: mailRes.error,
                  html: mailRes.html,
                },
              },
            }).catch(() => null);
          }
        }
      }

      const freshOrders = await getOrdersAsync();
      return NextResponse.json({
        success: true,
        cancelledCount: cancelledOrders.length,
        cancellationEmailsSent,
        orders: freshOrders.length > 0 ? freshOrders : orders,
      });
    }

    if (action === "restore") {
      const targetIds: string[] = Array.isArray(orderIds)
        ? orderIds
        : orderId
          ? [String(orderId)]
          : [];

      if (targetIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "Select at least one cancelled order to re-add." },
          { status: 400 }
        );
      }

      const { restoredOrders } = await restoreOrdersAsync(targetIds);
      if (restoredOrders.length === 0) {
        return NextResponse.json(
          { success: false, error: "Selected order(s) are not cancelled." },
          { status: 400 }
        );
      }

      const velocityResults: Array<{ orderId: string; orderNumber: number; success: boolean; error?: string; velocityOrderId?: string }> = [];
      const shiprocketResults: Array<{ orderId: string; orderNumber: number; success: boolean; error?: string; shiprocketOrderId?: number }> = [];
      let confirmationEmailsSent = 0;
      let trackingEmailsSent = 0;

      for (const ord of restoredOrders) {
        const alreadyActiveOnVelocity = Boolean(ord.velocityOrderId);
        const externalId = `${ord.id}-R${ord.restoreCount || 1}`;
        const carrierPayload = {
          orderId: externalId,
          orderDate: new Date().toISOString(),
          customer: ord.customer,
          delivery: ord.delivery,
          items: ord.items,
          paymentMethod: ord.payment.method,
          paymentStatus: ord.payment.status,
          subtotal: ord.subtotal,
          discount: ord.discount,
          shipping: ord.shipping,
          total: ord.total,
        };

        const [srOutcome, velOutcome, confEmail] = await Promise.all([
          alreadyActiveOnVelocity
            ? Promise.resolve({ success: false, skipped: true as const })
            : (shiprocket.createOrder(carrierPayload).catch((e: any) => ({
                success: false,
                error: e?.message || "Shiprocket trigger error",
              })) as Promise<Awaited<ReturnType<typeof shiprocket.createOrder>>>),
          alreadyActiveOnVelocity
            ? Promise.resolve({
                success: true,
                orderId: ord.velocityOrderId,
                shipmentId: ord.velocityShipmentId,
                awbCode: ord.velocityAwbCode,
                preserved: true as const,
              })
            : velocity.isConfigured()
              ? (velocity.createOrder(carrierPayload).catch((e: any) => ({
                  success: false,
                  error: e?.message || "Velocity trigger error",
                })) as Promise<Awaited<ReturnType<typeof velocity.createOrder>>>)
              : Promise.resolve({ success: false, skipped: true as const }),
          sendOrderInvoiceToCustomer(ord).catch(() => null),
        ]);

        const velData =
          velOutcome.success && !("skipped" in velOutcome)
            ? (velOutcome as Awaited<ReturnType<typeof velocity.createOrder>> & { preserved?: boolean })
            : null;
        const srData = !("skipped" in srOutcome) ? srOutcome : null;

        const notices = [
          srData?.success && (srData.shipmentId || srData.orderId)
            ? `Re-published to Shiprocket (Order ID: ${srData.orderId}, Shipment ID: ${srData.shipmentId})`
            : srData && !srData.success && srData.error
              ? `Shiprocket notice: ${srData.error}`
              : null,
          velData && (velData.shipmentId || velData.orderId)
            ? `Velocity Shipping (Order ID: ${velData.orderId || "-"}, Shipment ID: ${velData.shipmentId || "-"})`
            : !("skipped" in velOutcome) && "error" in velOutcome && velOutcome.error
              ? `Velocity notice: ${velOutcome.error}`
              : null,
        ].filter(Boolean);

        const activeAwb = velData?.awbCode || srData?.awbCode || ord.velocityAwbCode;
        const activeCarrier =
          velData?.awbCode || ord.velocityAwbCode
            ? "Velocity Shipping"
            : srData?.awbCode
              ? "Shiprocket Logistics"
              : undefined;

        await updateOrderStatusAsync(ord.id, {
          ...(srData?.success && (srData.shipmentId || srData.orderId)
            ? {
                shiprocketOrderId: srData.orderId,
                shiprocketShipmentId: srData.shipmentId,
                shiprocketCancelled: false,
              }
            : {}),
          ...(velData && !velData.preserved && (velData.shipmentId || velData.orderId)
            ? {
                velocityOrderId: velData.orderId,
                velocityShipmentId: velData.shipmentId,
                velocityAwbCode: velData.awbCode,
                velocityWarehouseId: velData.warehouseId,
                velocityCancelled: false,
              }
            : {}),
          ...(activeAwb
            ? {
                fulfillment: {
                  status: "In Transit" as const,
                  trackingNumber: activeAwb,
                  carrier: activeCarrier,
                  fulfilledAt: ord.fulfillment.fulfilledAt || new Date().toISOString(),
                },
                deliveryStatus: "In transit" as const,
              }
            : {}),
          ...(notices.length > 0 ? { notes: notices.join(" | ") } : {}),
        });

        await editOrderAsync(ord.id, {
          timelineEvent: {
            message: `Order #${ord.orderNumber} re-added live by Admin`,
            author: "Admin Staff",
            type: "system",
          },
        }).catch(() => null);

        if (velData && !velData.preserved && (velData.shipmentId || velData.orderId)) {
          await editOrderAsync(ord.id, {
            timelineEvent: {
              message: `Published to Velocity Shipping (Order ID: ${velData.orderId || "-"}, Shipment ID: ${velData.shipmentId || "-"})`,
              detail: velData.awbCode ? `AWB: ${velData.awbCode}` : undefined,
              author: "Velocity Sync",
              type: "fulfillment",
            },
          }).catch(() => null);
        } else if (velData?.preserved) {
          await editOrderAsync(ord.id, {
            timelineEvent: {
              message: `Restored active Velocity order (#${velData.orderId || "-"})`,
              detail: velData.awbCode ? `AWB: ${velData.awbCode}` : undefined,
              author: "Velocity Sync",
              type: "fulfillment",
            },
          }).catch(() => null);
        } else if (!("skipped" in velOutcome) && "error" in velOutcome && velOutcome.error) {
          await editOrderAsync(ord.id, {
            timelineEvent: {
              message: `Velocity re-add notice: ${velOutcome.error}`,
              author: "Velocity Sync",
              type: "fulfillment",
            },
          }).catch(() => null);
        }

        const custName = `${ord.customer.firstName} ${ord.customer.lastName || ""}`.trim();
        if (confEmail && ord.customer?.email) {
          if (confEmail.delivered) confirmationEmailsSent += 1;
          await editOrderAsync(ord.id, {
            timelineEvent: {
              message: confEmail.delivered
                ? `Order confirmation email re-sent to ${custName} (${ord.customer.email}).`
                : `Order confirmation email failed for ${custName} (${ord.customer.email}).`,
              author: "Email Automation",
              type: "email",
              emailLog: {
                kind: "confirmation",
                subject: confEmail.subject,
                to: ord.customer.email,
                status: confEmail.delivered ? "Delivered" : "Failed",
                provider: confEmail.provider,
                error: confEmail.error,
                html: confEmail.html,
              },
            },
          }).catch(() => null);
        }

        const latestList = await getOrdersAsync();
        const latestOrd = latestList.find((o) => o.id === ord.id) || ord;

        // If tracking number is available right away (or already attached), re-send tracking update email
        if (latestOrd.fulfillment.trackingNumber && latestOrd.customer?.email) {
          const trackEmail = await sendOrderShippingUpdateEmail(latestOrd).catch(() => null);
          if (trackEmail) {
            if (trackEmail.delivered) trackingEmailsSent += 1;
            await editOrderAsync(ord.id, {
              timelineEvent: {
                message: trackEmail.delivered
                  ? `Tracking details email sent to ${custName} (${latestOrd.customer.email}).`
                  : `Tracking details email failed for ${custName} (${latestOrd.customer.email}).`,
                author: "Email Automation",
                type: "email",
                emailLog: {
                  kind: "shipping",
                  subject: trackEmail.subject,
                  to: latestOrd.customer.email,
                  status: trackEmail.delivered ? "Delivered" : "Failed",
                  provider: trackEmail.provider,
                  error: trackEmail.error,
                  html: trackEmail.html,
                },
              },
            }).catch(() => null);
          }
        }

        velocityResults.push({
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          success: Boolean(velData),
          velocityOrderId: velData?.orderId,
          error: !("skipped" in velOutcome) && "error" in velOutcome ? velOutcome.error : undefined,
        });
        shiprocketResults.push({
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          success: Boolean(srData?.success),
          shiprocketOrderId: srData?.orderId,
          error: srData && !srData.success ? srData.error : undefined,
        });
      }

      if (velocity.isConfigured()) {
        await syncOrdersWithVelocity({ force: true, sendEmails: true }).catch(() => null);
      }

      const freshOrders = await getOrdersAsync();
      return NextResponse.json({
        success: true,
        restoredCount: restoredOrders.length,
        confirmationEmailsSent,
        trackingEmailsSent,
        velocityResults,
        shiprocketResults,
        orders: freshOrders,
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

      const activeDeleted = deletedOrders.filter((o) => !o.cancelled);
      const srIds = activeDeleted
        .map((o) => o.shiprocketOrderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      const velAwbs = activeDeleted
        .map((o) => o.velocityAwbCode || (o.velocityOrderId ? o.fulfillment?.trackingNumber : undefined))
        .filter((a): a is string => Boolean(a));
      const velOrderIds = activeDeleted
        .map((o) => o.velocityOrderId)
        .filter((id): id is string => Boolean(id));

      await Promise.all([
        srIds.length > 0 ? shiprocket.cancelOrder(srIds).catch(() => {}) : Promise.resolve(),
        velAwbs.length > 0 || velOrderIds.length > 0
          ? velocity.cancelOrder({ awbs: velAwbs, orderIds: velOrderIds }).catch(() => {})
          : Promise.resolve(),
      ]);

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

      const emailKind: "confirmation" | "invoice" | "shipping" | "cancellation" =
        body.kind === "shipping"
          ? "shipping"
          : body.kind === "cancellation"
            ? "cancellation"
            : body.kind === "confirmation"
              ? "confirmation"
              : "invoice";

      const emailRes =
        emailKind === "shipping"
          ? await sendOrderShippingUpdateEmail(targetOrder)
          : emailKind === "cancellation"
            ? await sendOrderCancellationEmail(targetOrder)
            : await sendOrderInvoiceToCustomer(targetOrder);

      const custName = `${targetOrder.customer.firstName} ${targetOrder.customer.lastName || ""}`.trim();
      const labelPrefix =
        emailKind === "shipping"
          ? "Shipping confirmation email"
          : emailKind === "cancellation"
            ? "Order cancellation email"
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

    if (action === "syncShiprocket" || action === "syncVelocity" || action === "syncLogistics") {
      const [srSync, velSync] = await Promise.all([
        action === "syncVelocity"
          ? Promise.resolve({ updatedCount: 0 })
          : syncOrdersWithShiprocket({ force: true, sendEmails: true }),
        action === "syncShiprocket" && !velocity.isConfigured()
          ? Promise.resolve({ updatedCount: 0 })
          : syncOrdersWithVelocity({ force: true, sendEmails: true }),
      ]);
      const orders = await getOrdersAsync();

      return NextResponse.json({
        success: true,
        updatedCount: (srSync.updatedCount || 0) + (velSync.updatedCount || 0),
        shiprocketUpdatedCount: srSync.updatedCount || 0,
        velocityUpdatedCount: velSync.updatedCount || 0,
        orders,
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
      let velocitySync:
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

      const syncTarget = body.syncTarget as "shiprocket" | "velocity" | undefined;
      const shouldSyncShiprocket =
        action === "editOrder" &&
        hasOrderFieldChanges &&
        Boolean(result.order.shiprocketOrderId) &&
        !result.order.cancelled &&
        (!syncTarget || syncTarget === "shiprocket");
      const shouldSyncVelocity =
        action === "editOrder" &&
        hasOrderFieldChanges &&
        Boolean(result.order.velocityOrderId) &&
        !result.order.cancelled &&
        (!syncTarget || syncTarget === "velocity");

      if (shouldSyncShiprocket || shouldSyncVelocity) {
        const orderPayload = {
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
        };

        const [srUpdate, velUpdate] = await Promise.all([
          shouldSyncShiprocket ? shiprocket.updateOrder(orderPayload) : Promise.resolve(null),
          shouldSyncVelocity
            ? velocity.updateOrder(orderPayload, result.order.velocityOrderId)
            : Promise.resolve(null),
        ]);

        if (srUpdate) {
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

        if (velUpdate) {
          velocitySync = {
            attempted: true,
            synced: velUpdate.success,
            error: velUpdate.error,
          };
          const loggedVel = await editOrderAsync(orderId, {
            timelineEvent: {
              message: velUpdate.success
                ? `Synced updated order total (₹${result.order.total.toLocaleString("en-IN")}) and details to Velocity (#${result.order.velocityOrderId}).`
                : `Saved in store, but Velocity update returned: ${velUpdate.error || "Unable to update"}`,
              author: "Velocity Sync",
              type: "fulfillment",
            },
          }).catch(() => null);
          if (loggedVel) {
            finalResult = loggedVel;
          }
        }
      }

      return NextResponse.json({
        success: true,
        order: finalResult.order,
        orders: finalResult.orders,
        shiprocketSync,
        velocitySync,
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
  const denied = requireAdmin(req);
  if (denied) return denied;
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
