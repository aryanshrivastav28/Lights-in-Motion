import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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

// GET /api/upload -> Returns direct client-to-CDN upload target so large videos bypass Vercel 4.5MB limit
export async function GET() {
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

// POST /api/upload -> Server upload to Vercel Blob or Cloudinary for files up to 4MB
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ success: false, error: "No file provided" }, { status: 400 });
    }

    const blobToken = getVercelBlobToken();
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
