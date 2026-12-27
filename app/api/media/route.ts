import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/security/admin-auth";
import { getSessionUserFromRequest } from "@/lib/data/customers-store";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  DEFAULT_MEDIA_CHUNK_SIZE,
  saveMediaChunk,
  saveMediaMeta,
} from "@/lib/data/media-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

function inferExtension(filename: string, mimeType: string): string {
  const extMatch = filename.match(/\.([a-zA-Z0-9]+)$/);
  if (extMatch) return extMatch[1].toLowerCase();
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("quicktime")) return "mov";
  if (mimeType.includes("matroska")) return "mkv";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  return mimeType.startsWith("video/") ? "mp4" : "webp";
}

export async function POST(request: NextRequest) {
  const isAdmin = isAdminRequest(request);
  const customerUser = isAdmin ? null : getSessionUserFromRequest(request);
  if (!isAdmin && !customerUser) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin) {
    const limited = enforceRateLimit(request, { keyPrefix: "media_cust", max: 30, windowMs: 15 * 60 * 1000 });
    if (limited) return limited;
  }
  try {
    const contentType = request.headers.get("content-type") || "";

    // JSON actions: init chunked upload
    if (contentType.includes("application/json")) {
      const body = await request.json();
      if (body.action === "init") {
        const mediaId =
          body.mediaId ||
          `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const filename = String(body.filename || "media.mp4");
        const mimeType = String(body.mimeType || "video/mp4");
        const totalSize = Number(body.totalSize) || 0;
        const chunkCount = Math.max(1, Number(body.chunkCount) || 1);
        const chunkSize = Number(body.chunkSize) || DEFAULT_MEDIA_CHUNK_SIZE;

        const savedDb = await saveMediaMeta({
          id: mediaId,
          filename,
          mimeType,
          totalSize,
          chunkCount,
          chunkSize,
        });

        const ext = inferExtension(filename, mimeType);
        return NextResponse.json({
          success: true,
          mediaId,
          persistedToCloud: savedDb,
          url: `/api/media/${mediaId}.${ext}`,
        });
      }
      return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
    }

    // Multipart formData: chunk upload or single-shot small file upload
    const formData = await request.formData();
    const action = String(formData.get("action") || "single");
    const mediaId = String(
      formData.get("mediaId") ||
        `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    );
    const file = (formData.get("chunk") || formData.get("file")) as Blob | null;

    if (!file) {
      return NextResponse.json({ success: false, error: "No binary chunk provided" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (action === "chunk") {
      const chunkIndex = Number(formData.get("chunkIndex") || 0);
      const savedDb = await saveMediaChunk(mediaId, chunkIndex, buffer);
      return NextResponse.json({
        success: true,
        mediaId,
        chunkIndex,
        persistedToCloud: savedDb,
      });
    }

    // Single small file upload (<= 3.5MB)
    const filename = String(formData.get("filename") || (file as File).name || "upload.webp");
    const mimeType = String(formData.get("mimeType") || file.type || "image/webp");
    await saveMediaMeta({
      id: mediaId,
      filename,
      mimeType,
      totalSize: buffer.length,
      chunkCount: 1,
      chunkSize: buffer.length || DEFAULT_MEDIA_CHUNK_SIZE,
    });
    const savedDb = await saveMediaChunk(mediaId, 0, buffer);
    const ext = inferExtension(filename, mimeType);

    return NextResponse.json({
      success: true,
      mediaId,
      persistedToCloud: savedDb,
      url: `/api/media/${mediaId}.${ext}`,
    });
  } catch (error) {
    console.error("Media upload error:", error);
    return NextResponse.json(
      { success: false, error: (error as Error).message || "Media upload failed" },
      { status: 500 }
    );
  }
}
