import nodemailer from "nodemailer";
import type { StoreOrder } from "@/lib/data/orders-store";
import type { StoredInquiry } from "@/lib/data/inquiries-store";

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
    "abhaykushwaha2549@gmail.com"
  );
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
    from: process.env.EMAIL_FROM?.trim() || `LIGHTINMOTION <${user}>`,
  };
}

function getResendConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || key.includes("placeholder")) return null;
  return {
    apiKey: key,
    from: process.env.EMAIL_FROM?.trim() || "LIGHTINMOTION <orders@lightinmotionofficial.com>",
  };
}

export function getEmailProviderStatus(): {
  configured: boolean;
  provider: "smtp" | "resend" | "none";
  adminEmail: string;
} {
  const adminEmail = getAdminNotificationEmail();
  if (getSmtpConfig()) return { configured: true, provider: "smtp", adminEmail };
  if (getResendConfig()) return { configured: true, provider: "resend", adminEmail };
  return { configured: false, provider: "none", adminEmail };
}

export async function sendMail(params: {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const smtp = getSmtpConfig();
  if (smtp) {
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

  const resend = getResendConfig();
  if (resend) {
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

  return {
    delivered: false,
    provider: "none",
    error: "No SMTP (SMTP_USER + SMTP_PASS) or RESEND_API_KEY configured in environment variables.",
  };
}

export function buildOrderInvoiceHtml(order: StoreOrder): string {
  const invoiceNumber = `INV-${order.id.replace(/^LIM-ORD-/, "")}`;
  const orderDate = new Date(order.createdAt || Date.now()).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const customerName = `${order.customer.firstName} ${order.customer.lastName || ""}`.trim();
  const paymentLabel =
    order.payment.method === "cod" ? "Cash on Delivery (COD)" : "Prepaid Online (Razorpay)";

  const itemRows = (order.items || [])
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 10px;border-bottom:1px solid #ececec;font-size:13px;color:#111;">
          <strong>${escapeHtml(item.title)}</strong>
          ${
            item.variantName
              ? `<div style="font-size:11px;color:#666;margin-top:2px;">Variant: ${escapeHtml(
                  item.variantName
                )}</div>`
              : ""
          }
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #ececec;font-size:13px;color:#111;text-align:center;">
          ${Number(item.quantity || 1)}
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #ececec;font-size:13px;color:#111;text-align:right;">
          ${formatINR(item.price)}
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #ececec;font-size:13px;color:#111;font-weight:700;text-align:right;">
          ${formatINR(Number(item.price) * Number(item.quantity || 1))}
        </td>
      </tr>
    `
    )
    .join("");

  return `
  <!doctype html>
  <html>
  <body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111;">
    <div style="max-width:640px;margin:24px auto;background:#ffffff;border:1px solid #e5e5e5;border-radius:12px;overflow:hidden;">
      <div style="background:#0d0d0d;color:#ffffff;padding:24px 28px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#a3a3a3;">Official Order Invoice</div>
          <div style="font-size:22px;font-weight:900;letter-spacing:-0.02em;margin-top:4px;">LIGHTINMOTION</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:12px;font-weight:700;color:#fff;">${escapeHtml(invoiceNumber)}</div>
          <div style="font-size:11px;color:#bdbdbd;margin-top:2px;">Order ID: ${escapeHtml(order.id)}</div>
        </div>
      </div>

      <div style="padding:26px 28px;">
        <p style="margin:0 0 14px;font-size:15px;font-weight:700;">Hi ${escapeHtml(
          customerName || "Customer"
        )},</p>
        <p style="margin:0 0 20px;font-size:13.5px;line-height:1.6;color:#444;">
          Thank you for your order with <strong>LIGHTINMOTION</strong>! Your order has been received and is queued for dispatch confirmation. Below is your official order summary &amp; invoice.
        </p>

        <table style="width:100%;border-collapse:collapse;margin-bottom:22px;background:#fafafa;border:1px solid #ececec;border-radius:8px;">
          <tr>
            <td style="padding:14px 16px;vertical-align:top;width:50%;font-size:12.5px;line-height:1.55;">
              <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.14em;color:#777;font-weight:700;margin-bottom:4px;">Billed &amp; Shipped To</div>
              <strong>${escapeHtml(customerName)}</strong><br/>
              ${escapeHtml(order.delivery.address)}${
                order.delivery.apartment ? `, ${escapeHtml(order.delivery.apartment)}` : ""
              }<br/>
              ${escapeHtml(order.delivery.city)}, ${escapeHtml(order.delivery.state)} - ${escapeHtml(
                order.delivery.pinCode
              )}<br/>
              ${escapeHtml(order.delivery.country)}<br/>
              Phone: ${escapeHtml(order.customer.phone)}
            </td>
            <td style="padding:14px 16px;vertical-align:top;width:50%;font-size:12.5px;line-height:1.55;">
              <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.14em;color:#777;font-weight:700;margin-bottom:4px;">Invoice Details</div>
              <strong>Invoice No:</strong> ${escapeHtml(invoiceNumber)}<br/>
              <strong>Order Date:</strong> ${escapeHtml(orderDate)}<br/>
              <strong>Payment Method:</strong> ${escapeHtml(paymentLabel)}<br/>
              <strong>Payment Status:</strong> ${escapeHtml(order.payment.status)}${
                order.payment.transactionId
                  ? `<br/><strong>Ref ID:</strong> ${escapeHtml(order.payment.transactionId)}`
                  : ""
              }
            </td>
          </tr>
        </table>

        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
          <thead>
            <tr style="background:#f3f4f6;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#555;">
              <th style="padding:10px;">Item</th>
              <th style="padding:10px;text-align:center;">Qty</th>
              <th style="padding:10px;text-align:right;">Price</th>
              <th style="padding:10px;text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
        </table>

        <table style="width:100%;border-collapse:collapse;margin-bottom:22px;">
          <tr>
            <td style="padding:4px 10px;font-size:13px;color:#555;text-align:right;">Subtotal:</td>
            <td style="padding:4px 10px;font-size:13px;color:#111;text-align:right;width:130px;">${formatINR(
              order.subtotal
            )}</td>
          </tr>
          ${
            order.discount > 0
              ? `<tr>
                  <td style="padding:4px 10px;font-size:13px;color:#15803d;text-align:right;">Discount${
                    order.discountCode ? ` (${escapeHtml(order.discountCode)})` : ""
                  }:</td>
                  <td style="padding:4px 10px;font-size:13px;color:#15803d;text-align:right;">-${formatINR(
                    order.discount
                  )}</td>
                </tr>`
              : ""
          }
          <tr>
            <td style="padding:4px 10px;font-size:13px;color:#555;text-align:right;">Shipping:</td>
            <td style="padding:4px 10px;font-size:13px;color:#111;text-align:right;">${
              order.shipping > 0 ? formatINR(order.shipping) : "FREE"
            }</td>
          </tr>
          <tr>
            <td style="padding:10px 10px 4px;font-size:15px;font-weight:900;color:#111;text-align:right;border-top:2px solid #111;">Grand Total:</td>
            <td style="padding:10px 10px 4px;font-size:16px;font-weight:900;color:#111;text-align:right;border-top:2px solid #111;">${formatINR(
              order.total
            )}</td>
          </tr>
        </table>

        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 14px;font-size:12px;color:#78350f;line-height:1.55;">
          <strong>Important Delivery Notice:</strong> Every order is confirmed with you by WhatsApp or phone call before shipping. Standard delivery takes 7–8 days from dispatch. Tracking details will be shared once dispatched.
        </div>

        <p style="margin:20px 0 0;font-size:11.5px;color:#777;text-align:center;">
          Need help or setup assistance? Visit <a href="https://lightinmotionofficial.com/setup-guide" style="color:#111;font-weight:700;">lightinmotionofficial.com/setup-guide</a>
        </p>
      </div>
    </div>
  </body>
  </html>
  `;
}

export async function sendOrderInvoiceEmails(order: StoreOrder): Promise<{
  customerEmailSent: boolean;
  adminEmailSent: boolean;
  provider: string;
}> {
  const invoiceNumber = `INV-${order.id.replace(/^LIM-ORD-/, "")}`;
  const html = buildOrderInvoiceHtml(order);
  const adminEmail = getAdminNotificationEmail();

  const tasks: Array<Promise<{ delivered: boolean; provider: string }>> = [];

  if (order.customer?.email && order.customer.email.includes("@")) {
    tasks.push(
      sendMail({
        to: order.customer.email,
        subject: `Order Confirmed & Invoice ${invoiceNumber} | LIGHTINMOTION`,
        html,
        replyTo: adminEmail,
      })
    );
  } else {
    tasks.push(Promise.resolve({ delivered: false, provider: "none" }));
  }

  tasks.push(
    sendMail({
      to: adminEmail,
      subject: `[New Order ${order.id}] ${formatINR(order.total)} from ${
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
          View and manage this request inside your <a href="https://lightinmotionofficial.com/admin">Admin Panel → Inquiries</a>.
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
