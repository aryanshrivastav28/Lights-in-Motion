import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/security/admin-auth";
import { getSetupGuidesData, saveSetupGuidesPatch } from "@/lib/data/setup-guides-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const data = await getSetupGuidesData();
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("GET /api/setup-guides error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load setup guides" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    if (!body?.target) {
      return NextResponse.json(
        { success: false, error: "Missing setup guide target" },
        { status: 400 }
      );
    }

    const result = await saveSetupGuidesPatch(body);
    try {
      revalidatePath("/setup-guide");
    } catch {}

    return NextResponse.json(
      {
        success: true,
        data: result.data,
        persistedToCloud: result.persistedToCloud,
        provider: result.provider,
        syncWarning: result.error,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("POST /api/setup-guides error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to save setup guide" },
      { status: 500 }
    );
  }
}
