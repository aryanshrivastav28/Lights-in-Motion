import { NextResponse } from "next/server";
import { checkCloudStatus } from "@/lib/data/cloud-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const status = await checkCloudStatus();
    return NextResponse.json(
      {
        success: true,
        ...status,
        crossDeviceReady: status.databaseConnected,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        databaseConnected: false,
        mediaStorageConfigured: false,
        crossDeviceReady: false,
        error: (error as Error).message,
      },
      { status: 500 }
    );
  }
}
