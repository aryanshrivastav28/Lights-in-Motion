import { NextRequest, NextResponse } from "next/server";
import { checkCloudStatus } from "@/lib/data/cloud-store";
import { requireAdmin } from "@/lib/security/admin-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const status = await checkCloudStatus();
    return NextResponse.json(
      {
        success: true,
        databaseConnected: status.databaseConnected,
        databaseProvider: status.databaseProvider,
        mediaStorageConfigured: status.mediaStorageConfigured,
        mediaProvider: status.mediaProvider,
        crossDeviceReady: status.databaseConnected,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        databaseConnected: false,
        mediaStorageConfigured: false,
        crossDeviceReady: false,
      },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
