import nodemailer from "nodemailer";
import type { StoreOrder } from "@/lib/data/orders-store";
import type { StoredInquiry } from "@/lib/data/inquiries-store";
import { buildOrderTrackingUrl } from "@/lib/security/order-token";
import { ADMIN_BASE_PATH } from "@/lib/config/admin-route";

function escapeHtml(value?: string | number | null): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getAdminNotificationEmail(): string {
  return (
    process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
    process.env.SMTP_USER?.trim() ||
    process.env.GMAIL_USER?.trim() ||
    "lightinmotion34@gmail.com"
  );
}

function normalizeFromAddress(raw: string | undefined, fallback: string): string {
  const cleaned = (raw || "").trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return fallback;
  // Normalize accidental underscore before angle bracket e.g. LIGHTINMOTION_<orders@...>
  const fixedUnderscore = cleaned.replace(/_(<[^>]+>)/, " $1").replace(/([^\s])(<[^>]+>)/, "$1 $2");
  return fixedUnderscore || fallback;
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER?.trim() || process.env.GMAIL_USER?.trim();
  const pass =
    process.env.SMTP_PASS?.trim() ||
    process.env.SMTP_PASSWORD?.trim() ||
    process.env.GMAIL_APP_PASSWORD?.trim();
  if (!user || !pass) return null;

  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  return {
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    from: `LIGHTINMOTION <${user}>`,
  };
}

function getResendConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || key.includes("placeholder")) return null;
  return {
    apiKey: key,
    from: normalizeFromAddress(
      process.env.EMAIL_FROM,
      "LIGHTINMOTION <orders@lightinmotionofficial.com>"
    ),
  };
}

export function getEmailProviderStatus(): {
  configured: boolean;
  provider: "smtp" | "resend" | "none";
  resendConfigured: boolean;
  smtpConfigured: boolean;
  fromAddress: string;
  adminEmail: string;
} {
  const adminEmail = getAdminNotificationEmail();
  const resend = getResendConfig();
  const smtp = getSmtpConfig();
  const preferSmtp = process.env.EMAIL_PROVIDER?.trim().toLowerCase() === "smtp";

  const provider: "smtp" | "resend" | "none" = preferSmtp
    ? smtp
      ? "smtp"
      : resend
        ? "resend"
        : "none"
    : resend
      ? "resend"
      : smtp
        ? "smtp"
        : "none";

  const fromAddress =
    provider === "resend" && resend
      ? resend.from
      : provider === "smtp" && smtp
        ? smtp.from
        : normalizeFromAddress(
            process.env.EMAIL_FROM,
            "LIGHTINMOTION <orders@lightinmotionofficial.com>"
          );

  return {
    configured: provider !== "none",
    provider,
    resendConfigured: Boolean(resend),
    smtpConfigured: Boolean(smtp),
    fromAddress,
    adminEmail,
  };
}

async function sendViaResend(
  resend: NonNullable<ReturnType<typeof getResendConfig>>,
  params: { to: string | string[]; subject: string; html: string; replyTo?: string }
): Promise<{ delivered: boolean; provider: string; error?: string }> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resend.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: resend.from,
        to: Array.isArray(params.to) ? params.to : [params.to],
        subject: params.subject,
        html: params.html,
        reply_to: params.replyTo,
      }),
    });
    if (res.ok) {
      return { delivered: true, provider: "resend" };
    }
    const errText = await res.text();
    console.warn("Resend API error:", errText);
    return { delivered: false, provider: "resend", error: errText };
  } catch (err) {
    console.warn("Resend fetch error:", (err as Error).message);
    return { delivered: false, provider: "resend", error: (err as Error).message };
  }
}

async function sendViaSmtp(
  smtp: NonNullable<ReturnType<typeof getSmtpConfig>>,
  params: { to: string | string[]; subject: string; html: string; replyTo?: string }
): Promise<{ delivered: boolean; provider: string; error?: string }> {
  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.auth,
      connectionTimeout: 4500,
      greetingTimeout: 4500,
      socketTimeout: 6000,
    });
    await transporter.sendMail({
      from: smtp.from,
      to: Array.isArray(params.to) ? params.to.join(", ") : params.to,
      subject: params.subject,
      html: params.html,
      replyTo: params.replyTo,
    });
    return { delivered: true, provider: "smtp" };
  } catch (err) {
    console.warn("SMTP sendMail error:", (err as Error).message);
    return { delivered: false, provider: "smtp", error: (err as Error).message };
  }
}

export async function sendMail(params: {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<{ delivered: boolean; provider: string; fallbackUsed?: boolean; primaryError?: string; error?: string }> {
  const resend = getResendConfig();
  const smtp = getSmtpConfig();
  const preferSmtp = process.env.EMAIL_PROVIDER?.trim().toLowerCase() === "smtp";

  const orderOfProviders = preferSmtp
    ? (["smtp", "resend"] as const)
    : (["resend", "smtp"] as const);

  let primaryError: string | undefined;

  for (const choice of orderOfProviders) {
    if (choice === "resend" && resend) {
      const result = await sendViaResend(resend, params);
      if (result.delivered) {
        return { ...result, fallbackUsed: Boolean(primaryError), primaryError };
      }
      primaryError = primaryError || result.error;
    }

    if (choice === "smtp" && smtp) {
      const result = await sendViaSmtp(smtp, params);
      if (result.delivered) {
        return { ...result, fallbackUsed: Boolean(primaryError), primaryError };
      }
      primaryError = primaryError || result.error;
    }
  }

  return {
    delivered: false,
    provider: "none",
    error:
      primaryError ||
      "No RESEND_API_KEY or SMTP (SMTP_USER + SMTP_PASS) configured in environment variables.",
  };
}

function formatRs(amount: number): string {
  return `Rs. ${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toAbsoluteMediaUrl(url?: string): string {
  const clean = (url || "").trim();
  if (!clean) return "https://lightinmotionofficial.com/logo.png";
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (clean.startsWith("data:")) return "https://lightinmotionofficial.com/logo.png";
  return `https://lightinmotionofficial.com${clean.startsWith("/") ? clean : `/${clean}`}`;
}

export function buildOrderInvoiceHtml(order: StoreOrder): string {
  const customerName = `${order.customer.firstName} ${order.customer.lastName || ""}`.trim() || "Customer";
  const paymentLabel =
    order.payment.method === "cod" ? "Cash on Delivery (COD)" : "Prepaid Online (Razorpay)";
  const paidToday =
    order.paidAmount !== undefined
      ? order.paidAmount
      : order.payment.status === "Paid"
        ? order.total
        : 0;
  const shippingLabel = order.shippingLabel || order.deliveryMethod || "Normal";
  const adminEmail = getAdminNotificationEmail();

  const itemRows = (order.items || [])
    .map(
      (item) => `
      <tr>
        <td style="padding:14px 0;border-bottom:1px solid #eeeeee;vertical-align:middle;width:68px;">
          <img src="${escapeHtml(toAbsoluteMediaUrl(item.image))}" alt="${escapeHtml(item.title)}" width="54" height="54" style="width:54px;height:54px;object-fit:cover;border-radius:8px;border:1px solid #e5e5e5;display:block;" />
        </td>
        <td style="padding:14px 12px 14px 0;border-bottom:1px solid #eeeeee;vertical-align:middle;font-size:14px;color:#111111;">
          <div style="font-weight:600;color:#111111;">${escapeHtml(item.title)} &times; ${Number(item.quantity || 1)}</div>
          ${
            item.variantName
              ? `<div style="font-size:12px;color:#71717a;margin-top:3px;">${escapeHtml(item.variantName)}${
                  item.sku ? ` • ${escapeHtml(item.sku)}` : ""
                }</div>`
              : ""
          }
        </td>
        <td style="padding:14px 0;border-bottom:1px solid #eeeeee;vertical-align:middle;font-size:14px;font-weight:600;color:#111111;text-align:right;white-space:nowrap;">
          ${formatRs(Number(item.price) * Number(item.quantity || 1))}
        </td>
      </tr>
    `
    )
    .join("");

  return `
  <!doctype html>
  <html>
  <body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111111;">
    <div style="max-width:600px;margin:0 auto;padding:28px 22px;background:#ffffff;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="font-size:20px;font-weight:900;letter-spacing:-0.02em;color:#111111;">LIGHTINMOTION</td>
          <td style="font-size:13px;color:#71717a;text-align:right;font-weight:500;">ORDER #${escapeHtml(order.orderNumber)}</td>
        </tr>
      </table>

      <h1 style="margin:0 0 10px;font-size:24px;font-weight:700;color:#111111;">Thank you for your order!</h1>
      <p style="margin:0 0 22px;font-size:14px;line-height:1.55;color:#52525b;">
        We&apos;re getting your order ready to be shipped. We will notify you when it has been sent.
      </p>

      <table style="border-collapse:collapse;margin-bottom:30px;">
        <tr>
          <td>
            <a href="${escapeHtml(buildOrderTrackingUrl(order))}" style="display:inline-block;background:#1990c6;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:13px 22px;border-radius:6px;">View your order</a>
          </td>
          <td style="padding-left:14px;font-size:14px;color:#52525b;">
            or <a href="https://lightinmotionofficial.com/store" style="color:#1990c6;text-decoration:none;font-weight:500;">Visit our store</a>
          </td>
        </tr>
      </table>

      <h2 style="margin:0 0 8px;font-size:17px;font-weight:700;color:#111111;">Order summary</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <tbody>
          ${itemRows}
        </tbody>
      </table>

      <table style="width:100%;border-collapse:collapse;margin-bottom:28px;">
        <tr>
          <td style="width:42%;"></td>
          <td style="padding:6px 0;font-size:14px;color:#71717a;">Subtotal</td>
          <td style="padding:6px 0;font-size:14px;color:#111111;font-weight:600;text-align:right;">${formatRs(order.subtotal)}</td>
        </tr>
        ${
          order.discount > 0
            ? `<tr>
                <td></td>
                <td style="padding:6px 0;font-size:14px;color:#15803d;">Discount${
                  order.discountCode ? ` (${escapeHtml(order.discountCode)})` : ""
                }</td>
                <td style="padding:6px 0;font-size:14px;color:#15803d;font-weight:600;text-align:right;">-${formatRs(
                  order.discount
                )}</td>
              </tr>`
            : ""
        }
        <tr>
          <td></td>
          <td style="padding:6px 0;font-size:14px;color:#71717a;">Shipping</td>
          <td style="padding:6px 0;font-size:14px;color:#111111;font-weight:600;text-align:right;">${formatRs(
            order.shipping || 0
          )}</td>
        </tr>
        <tr>
          <td></td>
          <td style="padding:6px 0 12px;font-size:14px;color:#71717a;border-bottom:1px solid #eeeeee;">Taxes</td>
          <td style="padding:6px 0 12px;font-size:14px;color:#111111;font-weight:600;text-align:right;border-bottom:1px solid #eeeeee;">Rs. 0.00</td>
        </tr>
        <tr>
          <td></td>
          <td style="padding:14px 0 4px;font-size:15px;font-weight:700;color:#111111;">Total</td>
          <td style="padding:14px 0 4px;font-size:19px;font-weight:800;color:#111111;text-align:right;">${formatRs(
            order.total
          )} <span style="font-size:12px;color:#71717a;font-weight:600;">INR</span></td>
        </tr>
        <tr>
          <td></td>
          <td style="padding:4px 0;font-size:14px;color:#52525b;">Total paid today</td>
          <td style="padding:4px 0;font-size:14px;font-weight:700;color:#111111;text-align:right;">${formatRs(
            paidToday
          )} <span style="font-size:11px;color:#71717a;">INR</span></td>
        </tr>
      </table>

      <div style="border-top:1px solid #eeeeee;padding-top:24px;">
        <h2 style="margin:0 0 16px;font-size:17px;font-weight:700;color:#111111;">Customer information</h2>
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="vertical-align:top;width:50%;padding-right:14px;padding-bottom:18px;font-size:13.5px;line-height:1.55;color:#52525b;">
              <div style="font-weight:700;color:#111111;margin-bottom:4px;">Shipping address</div>
              ${escapeHtml(customerName)}<br/>
              ${escapeHtml(order.delivery.address)}${
                order.delivery.apartment ? `<br/>${escapeHtml(order.delivery.apartment)}` : ""
              }<br/>
              ${escapeHtml(order.delivery.pinCode)} ${escapeHtml(order.delivery.city)} ${escapeHtml(
                order.delivery.state
              )}<br/>
              ${escapeHtml(order.delivery.country)}
            </td>
            <td style="vertical-align:top;width:50%;padding-bottom:18px;font-size:13.5px;line-height:1.55;color:#52525b;">
              <div style="font-weight:700;color:#111111;margin-bottom:4px;">Billing address</div>
              ${escapeHtml(customerName)}<br/>
              ${escapeHtml(order.delivery.address)}${
                order.delivery.apartment ? `<br/>${escapeHtml(order.delivery.apartment)}` : ""
              }<br/>
              ${escapeHtml(order.delivery.pinCode)} ${escapeHtml(order.delivery.city)} ${escapeHtml(
                order.delivery.state
              )}<br/>
              ${escapeHtml(order.delivery.country)}
            </td>
          </tr>
          <tr>
            <td style="vertical-align:top;width:50%;padding-right:14px;font-size:13.5px;line-height:1.55;color:#52525b;">
              <div style="font-weight:700;color:#111111;margin-bottom:4px;">Payment</div>
              ${escapeHtml(paymentLabel)}
            </td>
            <td style="vertical-align:top;width:50%;font-size:13.5px;line-height:1.55;color:#52525b;">
              <div style="font-weight:700;color:#111111;margin-bottom:4px;">Shipping method</div>
              ${escapeHtml(shippingLabel)}
            </td>
          </tr>
        </table>
      </div>

      <div style="border-top:1px solid #eeeeee;margin-top:26px;padding-top:18px;font-size:12.5px;color:#71717a;line-height:1.55;">
        If you have any questions, reply to this email or contact us at
        <a href="mailto:${escapeHtml(adminEmail)}" style="color:#1990c6;text-decoration:none;">${escapeHtml(
          adminEmail
        )}</a>.
      </div>
    </div>
  </body>
  </html>
  `;
}

export function buildOrderConfirmationEmailData(order: StoreOrder): {
  subject: string;
  html: string;
} {
  return {
    subject: `Order #${order.orderNumber} confirmed`,
    html: buildOrderInvoiceHtml(order),
  };
}

export function buildOrderShippingEmailData(order: StoreOrder): {
  subject: string;
  html: string;
} {
  const adminEmail = getAdminNotificationEmail();
  const customerName = `${order.customer.firstName} ${order.customer.lastName || ""}`.trim() || "Customer";
  const statusLabel =
    order.fulfillment.status === "Delivered"
      ? "Delivered"
      : order.fulfillment.status === "In Transit"
        ? "In Transit"
        : "Dispatched & Shipped";

  const trackingBlock = order.fulfillment.trackingNumber
    ? `
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:18px 0;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#64748b;font-weight:700;">Shipment Tracking Details</div>
        <div style="margin-top:8px;font-size:13.5px;color:#0f172a;">
          <strong>Courier Partner:</strong> ${escapeHtml(order.fulfillment.carrier || "Express Courier")}<br/>
          <strong>Tracking / AWB Number:</strong> <span style="font-family:monospace;font-weight:700;">${escapeHtml(order.fulfillment.trackingNumber)}</span><br/>
          <strong>Status:</strong> ${escapeHtml(statusLabel)}
        </div>
      </div>
    `
    : "";

  const itemSummary = (order.items || [])
    .map(
      (it) =>
        `<li style="margin-bottom:6px;">${escapeHtml(it.title)} (${escapeHtml(it.variantName)}) &times; ${it.quantity} — <strong>${formatRs(it.price * it.quantity)}</strong></li>`
    )
    .join("");

  const html = `
  <!doctype html>
  <html>
  <body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111111;">
    <div style="max-width:600px;margin:0 auto;padding:28px 22px;background:#ffffff;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="font-size:20px;font-weight:900;letter-spacing:-0.02em;color:#111111;">LIGHTINMOTION</td>
          <td style="font-size:13px;color:#71717a;text-align:right;font-weight:500;">ORDER #${escapeHtml(order.orderNumber)}</td>
        </tr>
      </table>
      <h1 style="margin:0 0 10px;font-size:22px;font-weight:700;color:#111111;">Your order is ${escapeHtml(statusLabel)}</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#52525b;">
        Hi <strong>${escapeHtml(customerName)}</strong>, your LIGHTINMOTION order <strong>#${escapeHtml(order.orderNumber)}</strong> has a shipping update.
      </p>
      ${trackingBlock}
      <table style="border-collapse:collapse;margin:18px 0 22px;">
        <tr>
          <td>
            <a href="${escapeHtml(buildOrderTrackingUrl(order))}" style="display:inline-block;background:#1990c6;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:6px;">View live order status</a>
          </td>
        </tr>
      </table>
      <div style="margin-top:16px;">
        <strong style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#555;">Items in this shipment:</strong>
        <ul style="padding-left:18px;margin:8px 0 0;font-size:13.5px;color:#111;">
          ${itemSummary}
        </ul>
      </div>
      <div style="border-top:1px solid #eeeeee;margin-top:26px;padding-top:18px;font-size:12.5px;color:#71717a;line-height:1.55;">
        If you have any questions, reply to this email or contact us at
        <a href="mailto:${escapeHtml(adminEmail)}" style="color:#1990c6;text-decoration:none;">${escapeHtml(
          adminEmail
        )}</a>.
      </div>
    </div>
  </body>
  </html>
  `;

  return {
    subject: `Order #${order.orderNumber} ${statusLabel}${order.fulfillment.trackingNumber ? ` (AWB: ${order.fulfillment.trackingNumber})` : ""}`,
    html,
  };
}

export async function sendOrderInvoiceEmails(order: StoreOrder): Promise<{
  customerEmailSent: boolean;
  adminEmailSent: boolean;
  provider: string;
  subject: string;
  html: string;
  error?: string;
}> {
  const { subject, html } = buildOrderConfirmationEmailData(order);
  const adminEmail = getAdminNotificationEmail();

  const tasks: Array<Promise<{ delivered: boolean; provider: string; error?: string }>> = [];

  if (order.customer?.email && order.customer.email.includes("@")) {
    tasks.push(
      sendMail({
        to: order.customer.email,
        subject,
        html,
        replyTo: adminEmail,
      })
    );
  } else {
    tasks.push(Promise.resolve({ delivered: false, provider: "none", error: "Missing customer email" }));
  }

  tasks.push(
    sendMail({
      to: adminEmail,
      subject: `[New Order #${order.orderNumber}] ${formatINR(order.total)} from ${
        order.customer.firstName
      } (${order.payment.method.toUpperCase()})`,
      html,
      replyTo: order.customer?.email || undefined,
    })
  );

  const [custRes, adminRes] = await Promise.all(tasks);
  return {
    customerEmailSent: custRes.delivered,
    adminEmailSent: adminRes.delivered,
    provider: custRes.provider !== "none" ? custRes.provider : adminRes.provider,
    subject,
    html,
    error: custRes.error,
  };
}

export async function sendOrderInvoiceToCustomer(order: StoreOrder): Promise<{
  delivered: boolean;
  provider: string;
  subject: string;
  html: string;
  error?: string;
}> {
  const { subject, html } = buildOrderConfirmationEmailData(order);
  if (!order.customer?.email || !order.customer.email.includes("@")) {
    return {
      delivered: false,
      provider: "none",
      subject,
      html,
      error: "Customer email address is missing or invalid.",
    };
  }
  const adminEmail = getAdminNotificationEmail();

  const res = await sendMail({
    to: order.customer.email,
    subject,
    html,
    replyTo: adminEmail,
  });

  return {
    ...res,
    subject,
    html,
  };
}

export async function sendOrderShippingUpdateEmail(order: StoreOrder): Promise<{
  delivered: boolean;
  provider: string;
  subject: string;
  html: string;
  error?: string;
}> {
  const { subject, html } = buildOrderShippingEmailData(order);
  if (!order.customer?.email || !order.customer.email.includes("@")) {
    return {
      delivered: false,
      provider: "none",
      subject,
      html,
      error: "Customer email address is missing.",
    };
  }

  const adminEmail = getAdminNotificationEmail();
  const res = await sendMail({
    to: order.customer.email,
    subject,
    html,
    replyTo: adminEmail,
  });

  return {
    ...res,
    subject,
    html,
  };
}

export function buildOrderCancellationEmailData(order: StoreOrder): {
  subject: string;
  html: string;
} {
  const adminEmail = getAdminNotificationEmail();
  const customerName =
    `${order.customer.firstName} ${order.customer.lastName || ""}`.trim() || "Customer";

  const itemSummary = (order.items || [])
    .map(
      (it) =>
        `<li style="margin-bottom:6px;">${escapeHtml(it.title)} (${escapeHtml(
          it.variantName
        )}) &times; ${it.quantity} — <strong>${formatRs(it.price * it.quantity)}</strong></li>`
    )
    .join("");

  const paymentNote =
    order.payment.method === "razorpay" || order.payment.status === "Refunded"
      ? "If you already paid online, your refund will be processed back to your original payment method."
      : "Since this was a Cash on Delivery (COD) order, no payment has been collected.";

  const html = `
  <!doctype html>
  <html>
  <body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111111;">
    <div style="max-width:600px;margin:0 auto;padding:28px 22px;background:#ffffff;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="font-size:20px;font-weight:900;letter-spacing:-0.02em;color:#111111;">LIGHTINMOTION</td>
          <td style="font-size:13px;color:#71717a;text-align:right;font-weight:500;">ORDER #${escapeHtml(order.orderNumber)}</td>
        </tr>
      </table>
      <h1 style="margin:0 0 10px;font-size:22px;font-weight:700;color:#111111;">Order #${escapeHtml(order.orderNumber)} has been cancelled</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.55;color:#52525b;">
        Hi <strong>${escapeHtml(customerName)}</strong>, your LIGHTINMOTION order <strong>#${escapeHtml(order.orderNumber)}</strong> has been cancelled.
      </p>
      <p style="margin:0 0 18px;font-size:13.5px;line-height:1.55;color:#52525b;background:#fef2f2;border:1px solid #fecaca;padding:12px 14px;border-radius:8px;">
        ${escapeHtml(paymentNote)}
      </p>
      <div style="margin-top:16px;">
        <strong style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#555;">Cancelled items:</strong>
        <ul style="padding-left:18px;margin:8px 0 0;font-size:13.5px;color:#111;">
          ${itemSummary}
        </ul>
      </div>
      <table style="border-collapse:collapse;margin:22px 0;">
        <tr>
          <td>
            <a href="https://lightinmotionofficial.com/store" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:6px;">Visit our store</a>
          </td>
        </tr>
      </table>
      <div style="border-top:1px solid #eeeeee;margin-top:26px;padding-top:18px;font-size:12.5px;color:#71717a;line-height:1.55;">
        If you have any questions, reply to this email or contact us at
        <a href="mailto:${escapeHtml(adminEmail)}" style="color:#1990c6;text-decoration:none;">${escapeHtml(
          adminEmail
        )}</a>.
      </div>
    </div>
  </body>
  </html>
  `;

  return {
    subject: `Order #${order.orderNumber} cancelled`,
    html,
  };
}

export async function sendOrderCancellationEmail(order: StoreOrder): Promise<{
  delivered: boolean;
  provider: string;
  subject: string;
  html: string;
  error?: string;
}> {
  const { subject, html } = buildOrderCancellationEmailData(order);
  if (!order.customer?.email || !order.customer.email.includes("@")) {
    return {
      delivered: false,
      provider: "none",
      subject,
      html,
      error: "Customer email address is missing.",
    };
  }

  const adminEmail = getAdminNotificationEmail();
  const res = await sendMail({
    to: order.customer.email,
    subject,
    html,
    replyTo: adminEmail,
  });

  return {
    ...res,
    subject,
    html,
  };
}

export async function sendInquiryNotificationEmails(inquiry: StoredInquiry): Promise<{
  adminEmailSent: boolean;
  customerAckSent: boolean;
  provider: string;
}> {
  const adminEmail = getAdminNotificationEmail();
  const typeLabel =
    inquiry.type === "reseller"
      ? "Wholesale & Reseller Inquiry"
      : inquiry.type === "affiliate"
        ? "Creator Hunt Application"
        : inquiry.type === "returns"
          ? "Return / Exchange Request"
          : inquiry.type === "warranty"
            ? "Warranty Support Request"
            : "Customer Support Query";

  const adminHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:16px auto;border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;">
      <div style="background:#111;color:#fff;padding:18px 22px;">
        <div style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#a3a3a3;">${escapeHtml(
          typeLabel
        )}</div>
        <h2 style="margin:4px 0 0;font-size:18px;">New Request: ${escapeHtml(inquiry.ticketId)}</h2>
      </div>
      <div style="padding:20px 22px;font-size:13.5px;line-height:1.6;color:#222;">
        <p><strong>Name:</strong> ${escapeHtml(inquiry.name || "Not provided")}</p>
        <p><strong>Email:</strong> ${escapeHtml(inquiry.email)}</p>
        <p><strong>Phone / WhatsApp:</strong> ${escapeHtml(inquiry.phone || "Not provided")}</p>
        ${inquiry.company ? `<p><strong>Company / Social Handle:</strong> ${escapeHtml(inquiry.company)}</p>` : ""}
        ${inquiry.orderId ? `<p><strong>Order ID:</strong> ${escapeHtml(inquiry.orderId)}</p>` : ""}
        ${inquiry.variant ? `<p><strong>Reason / Detail:</strong> ${escapeHtml(inquiry.variant)}</p>` : ""}
        <div style="margin-top:14px;padding:12px 14px;background:#f7f7f7;border-radius:8px;border:1px solid #e5e5e5;">
          <strong>Message:</strong><br/>${escapeHtml(inquiry.message).replace(/\n/g, "<br/>")}
        </div>
        <p style="margin-top:18px;font-size:12px;color:#666;">
          View and manage this request inside your <a href="https://lightinmotionofficial.com${ADMIN_BASE_PATH}">Admin Panel → Inquiries</a>.
        </p>
      </div>
    </div>
  `;

  const customerHtml = `
    <div style="font-family:Arial,sans-serif;max-width:580px;margin:16px auto;border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;">
      <div style="background:#111;color:#fff;padding:18px 22px;">
        <div style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#a3a3a3;">LIGHTINMOTION Support</div>
        <h2 style="margin:4px 0 0;font-size:18px;">We received your request (${escapeHtml(
          inquiry.ticketId
        )})</h2>
      </div>
      <div style="padding:20px 22px;font-size:13.5px;line-height:1.6;color:#222;">
        <p>Hi ${escapeHtml(inquiry.name || "there")},</p>
        <p>Thanks for contacting <strong>LIGHTINMOTION</strong> regarding <strong>${escapeHtml(
          typeLabel
        )}</strong>. Our team has received your ticket and will review &amp; respond shortly.</p>
        <p style="font-size:12px;color:#666;">Ticket Reference: <strong>${escapeHtml(
          inquiry.ticketId
        )}</strong></p>
      </div>
    </div>
  `;

  const [adminRes, custRes] = await Promise.all([
    sendMail({
      to: adminEmail,
      subject: `[${inquiry.ticketId}] ${typeLabel} from ${inquiry.name || inquiry.email}`,
      html: adminHtml,
      replyTo: inquiry.email,
    }),
    sendMail({
      to: inquiry.email,
      subject: `Request Received (${inquiry.ticketId}) | LIGHTINMOTION`,
      html: customerHtml,
      replyTo: adminEmail,
    }),
  ]);

  return {
    adminEmailSent: adminRes.delivered,
    customerAckSent: custRes.delivered,
    provider: adminRes.provider,
  };
}
