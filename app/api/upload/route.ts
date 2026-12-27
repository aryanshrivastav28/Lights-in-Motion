import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAdminRequest } from "@/lib/security/admin-auth";
import { getSessionUserFromRequest } from "@/lib/data/customers-store";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (
    cloudName &&
    apiKey &&
    apiSecret &&
    !cloudName.includes("placeholder") &&
    !apiKey.includes("placeholder") &&
    !apiSecret.includes("placeholder")
  ) {
    return { cloudName, apiKey, apiSecret };
  }
  return null;
}

function getVercelBlobToken() {
  const entry = Object.entries(process.env).find(
    ([k, v]) =>
      (k === "BLOB_READ_WRITE_TOKEN" || k.endsWith("_BLOB_READ_WRITE_TOKEN")) &&
      typeof v === "string" &&
      v.trim().length > 0 &&
      !v.includes("placeholder")
  );
  return entry ? entry[1] : null;
}

function deriveSupabaseUrl(): string | null {
  const explicit =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (explicit && !explicit.includes("placeholder") && explicit.startsWith("https://")) {
    return explicit.replace(/\/$/, "");
  }
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  const match = dbUrl.match(/postgres\.([a-z0-9]{15,30})[:@]/i);
  if (match?.[1] && match[1] !== "gkliawcdemqnzxvzreiz") {
    return `https://${match[1]}.supabase.co`;
  }
  return null;
}

function getSupabaseStorageConfig() {
  const supabaseUrl = deriveSupabaseUrl();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    supabaseUrl &&
    serviceKey &&
    serviceKey.trim().length > 20 &&
    !serviceKey.includes("placeholder")
  ) {
    return {
      supabaseUrl,
      serviceKey: serviceKey.trim(),
      bucket: process.env.SUPABASE_STORAGE_BUCKET || "lim-media",
    };
  }
  return null;
}

let supabaseBucketReady = false;

async function ensureSupabaseBucket(supabaseUrl: string, serviceKey: string, bucket: string) {
  if (supabaseBucketReady) return;
  try {
    await fetch(`${supabaseUrl}/storage/v1/bucket`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id: bucket, name: bucket, public: true }),
    });
    supabaseBucketReady = true;
  } catch {
    // non-fatal, signed upload will confirm bucket
  }
}

// GET /api/upload -> Returns direct client-to-CDN upload target so large videos bypass Vercel 4.5MB limit
export async function GET(request: NextRequest) {
  const isAdmin = isAdminRequest(request);
  const customerUser = isAdmin ? null : getSessionUserFromRequest(request);
  if (!isAdmin && !customerUser) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin) {
    const limited = enforceRateLimit(request, { keyPrefix: "upload_cust", max: 12, windowMs: 15 * 60 * 1000 });
    if (limited) return limited;
  }
  const supabase = getSupabaseStorageConfig();
  if (supabase) {
    const { searchParams } = new URL(request.url);
    const rawName = (searchParams.get("filename") || "upload.mp4").replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `uploads/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${rawName}`;
    await ensureSupabaseBucket(supabase.supabaseUrl, supabase.serviceKey, supabase.bucket);

    try {
      const signRes = await fetch(
        `${supabase.supabaseUrl}/storage/v1/object/upload/sign/${supabase.bucket}/${objectPath}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${supabase.serviceKey}`,
            apikey: supabase.serviceKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        }
      );
      const signJson = await signRes.json().catch(() => null);
      if (signRes.ok && (signJson?.url || signJson?.signedURL)) {
        const signedRel = signJson.url || signJson.signedURL;
        const uploadUrl = signedRel.startsWith("http")
          ? signedRel
          : `${supabase.supabaseUrl}/storage/v1${signedRel.startsWith("/") ? "" : "/"}${signedRel}`;
        const publicUrl = `${supabase.supabaseUrl}/storage/v1/object/public/${supabase.bucket}/${objectPath}`;
        return NextResponse.json({
          success: true,
          provider: "supabase-storage",
          uploadUrl,
          publicUrl,
        });
      }
    } catch {
      // fall through cleanly to other providers
    }
  }

  const cloudinary = getCloudinaryConfig();
  if (cloudinary) {
    const timestamp = Math.round(Date.now() / 1000);
    const folder = "lightinmotion_products";
    const signatureBase = `folder=${folder}&timestamp=${timestamp}${cloudinary.apiSecret}`;
    const signature = crypto.createHash("sha1").update(signatureBase).digest("hex");

    return NextResponse.json({
      success: true,
      provider: "cloudinary",
      cloudName: cloudinary.cloudName,
      apiKey: cloudinary.apiKey,
      timestamp,
      folder,
      signature,
    });
  }

  const blobToken = getVercelBlobToken();
  if (blobToken) {
    return NextResponse.json({
      success: true,
      provider: "vercel-blob",
    });
  }

  return NextResponse.json({
    success: true,
    provider: "inline",
  });
}

// POST /api/upload -> Vercel Blob direct client-upload token exchange OR server upload (<= 4MB)
export async function POST(request: NextRequest) {
  const isAdmin = isAdminRequest(request);
  const customerUser = isAdmin ? null : getSessionUserFromRequest(request);
  if (!isAdmin && !customerUser) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin) {
    const limited = enforceRateLimit(request, { keyPrefix: "upload_cust", max: 12, windowMs: 15 * 60 * 1000 });
    if (limited) return limited;
  }
  try {
    const contentType = request.headers.get("content-type") || "";
    const blobToken = getVercelBlobToken();

    // Direct browser-to-Vercel-Blob client uploads (handles large videos > 4.5MB up to 500MB)
    if (contentType.includes("application/json")) {
      if (!blobToken) {
        return NextResponse.json(
          { error: "BLOB_READ_WRITE_TOKEN is not configured." },
          { status: 400 }
        );
      }
      const body = (await request.json()) as HandleUploadBody;
      const jsonResponse = await handleUpload({
        body,
        request,
        token: blobToken,
        onBeforeGenerateToken: async () => ({
          allowedContentTypes: [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "image/avif",
            "video/mp4",
            "video/quicktime",
            "video/webm",
            "video/x-matroska",
          ],
          addRandomSuffix: true,
          maximumSizeInBytes: 500 * 1024 * 1024,
        }),
        onUploadCompleted: async () => {},
      });
      return NextResponse.json(jsonResponse);
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ success: false, error: "No file provided" }, { status: 400 });
    }

    if (blobToken) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const targetPath = `products/${Date.now()}-${safeName}`;
      const buffer = await file.arrayBuffer();

      const res = await fetch(`https://blob.vercel-storage.com/${targetPath}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${blobToken}`,
          "x-content-type": file.type || "application/octet-stream",
          "x-api-version": "7",
        },
        body: buffer,
      });

      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json(
          { success: false, error: data?.error?.message || "Vercel Blob upload failed" },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        url: data.url,
        provider: "vercel-blob",
      });
    }

    const cloudinary = getCloudinaryConfig();
    if (cloudinary) {
      const timestamp = Math.round(Date.now() / 1000);
      const folder = "lightinmotion_products";
      const signatureBase = `folder=${folder}&timestamp=${timestamp}${cloudinary.apiSecret}`;
      const signature = crypto.createHash("sha1").update(signatureBase).digest("hex");

      const upstreamForm = new FormData();
      upstreamForm.append("file", file);
      upstreamForm.append("api_key", cloudinary.apiKey);
      upstreamForm.append("timestamp", String(timestamp));
      upstreamForm.append("folder", folder);
      upstreamForm.append("signature", signature);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/auto/upload`,
        {
          method: "POST",
          body: upstreamForm,
        }
      );
      const data = await res.json();
      if (!res.ok || !data.secure_url) {
        return NextResponse.json(
          { success: false, error: data?.error?.message || "Cloudinary upload failed" },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        url: data.secure_url,
        provider: "cloudinary",
      });
    }

    return NextResponse.json(
      {
        success: false,
        provider: "inline",
        error: "No cloud media provider (BLOB_READ_WRITE_TOKEN or CLOUDINARY) configured.",
      },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message || "Upload failed" },
      { status: 500 }
    );
  }
}
