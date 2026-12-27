import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/admin-auth";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  addInquiryAsync,
  deleteInquiryAsync,
  getAllInquiriesAsync,
  InquiryStatus,
  StoredInquiry,
  updateInquiryStatusAsync,
} from "@/lib/data/inquiries-store";
import { getEmailProviderStatus, sendInquiryNotificationEmails } from "@/lib/email/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const inquiries = await getAllInquiriesAsync();
    const emailStatus = getEmailProviderStatus();
    return NextResponse.json(
      {
        success: true,
        inquiries,
        count: inquiries.length,
        emailStatus,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("GET /api/contact error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch inquiries" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, {
    keyPrefix: "contact_post",
    max: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) return limited;
  try {
    const body = await req.json();
    const { type, name, email, phone, company, message, orderId, variant } = body;

    if (
      !email ||
      typeof email !== "string" ||
      !email.includes("@") ||
      !message ||
      typeof message !== "string" ||
      message.trim().length > 4000
    ) {
      return NextResponse.json(
        { success: false, error: "Valid email and message (max 4000 chars) are required." },
        { status: 400 }
      );
    }

    const ticketId = `LIM-${(type || "GEN").toUpperCase().slice(0, 3)}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const entry: StoredInquiry = {
      ticketId,
      type: type || "general",
      name,
      email,
      phone,
      company,
      orderId,
      variant,
      message,
      status: "pending",
      receivedAt: new Date().toISOString(),
    };

    try {
      await addInquiryAsync(entry);
    } catch (persistErr) {
      console.warn("Non-fatal inquiry persistence warning:", persistErr);
    }

    let emailOutcome = { adminEmailSent: false, customerAckSent: false, provider: "none" };
    try {
      emailOutcome = await sendInquiryNotificationEmails(entry);
      if (emailOutcome.adminEmailSent) {
        await updateInquiryStatusAsync(ticketId, { adminEmailSent: true });
      }
    } catch (emailErr) {
      console.warn("Non-fatal inquiry email notification warning:", emailErr);
    }

    return NextResponse.json({
      success: true,
      ticketId,
      adminEmailSent: emailOutcome.adminEmailSent,
      message: `Your request (${ticketId}) has been logged successfully. Our team will contact you at ${email} within 24 hours.`,
    });
  } catch (error) {
    console.error("Error processing contact request:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process your request. Please try again." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const { ticketId, status, adminNote } = body as {
      ticketId?: string;
      status?: InquiryStatus;
      adminNote?: string;
    };

    if (!ticketId) {
      return NextResponse.json({ success: false, error: "ticketId is required" }, { status: 400 });
    }

    const updated = await updateInquiryStatusAsync(ticketId, { status, adminNote });
    if (!updated) {
      return NextResponse.json({ success: false, error: "Inquiry not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, inquiry: updated });
  } catch (error) {
    console.error("PATCH /api/contact error:", error);
    return NextResponse.json({ success: false, error: "Failed to update inquiry" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(req.url);
    const ticketId = searchParams.get("ticketId");
    if (!ticketId) {
      return NextResponse.json({ success: false, error: "ticketId is required" }, { status: 400 });
    }
    const deleted = await deleteInquiryAsync(ticketId);
    return NextResponse.json({ success: deleted });
  } catch (error) {
    console.error("DELETE /api/contact error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete inquiry" }, { status: 500 });
  }
}
