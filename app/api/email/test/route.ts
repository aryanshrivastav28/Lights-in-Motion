import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/admin-auth";
import {
  getAdminNotificationEmail,
  getEmailProviderStatus,
  sendMail,
} from "@/lib/email/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json(
    {
      success: true,
      ...getEmailProviderStatus(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const status = getEmailProviderStatus();
    const targetEmail =
      typeof body?.to === "string" && body.to.includes("@")
        ? body.to.trim()
        : getAdminNotificationEmail();

    const result = await sendMail({
      to: targetEmail,
      subject: "Test Email Connected | LIGHTINMOTION",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:20px auto;border:1px solid #e5e5e5;border-radius:12px;overflow:hidden;">
          <div style="background:#0d0d0d;color:#fff;padding:20px 24px;">
            <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#a3a3a3;">Email Automation Verified</div>
            <h2 style="margin:4px 0 0;font-size:18px;">LIGHTINMOTION Email System Active</h2>
          </div>
          <div style="padding:22px 24px;font-size:13.5px;line-height:1.6;color:#222;">
            <p style="margin:0 0 12px;">Your automated order confirmation, invoice, shipping tracking, and support emails are live.</p>
            <p style="margin:0;font-size:12px;color:#555;">
              <strong>Active Provider:</strong> ${status.provider.toUpperCase()}<br/>
              <strong>Sender Address:</strong> ${status.fromAddress.replace(/</g, "&lt;").replace(/>/g, "&gt;")}<br/>
              <strong>Timestamp (IST):</strong> ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
            </p>
          </div>
        </div>
      `,
      replyTo: status.adminEmail,
    });

    return NextResponse.json({
      success: result.delivered,
      delivered: result.delivered,
      provider: result.provider,
      fallbackUsed: Boolean(result.fallbackUsed),
      primaryError: result.primaryError,
      error: result.error,
      to: targetEmail,
      status,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        delivered: false,
        error: (error as Error).message || "Failed to send test email.",
      },
      { status: 500 }
    );
  }
}
