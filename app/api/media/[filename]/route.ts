import { NextRequest, NextResponse } from "next/server";
import { getMediaChunk, getMediaMeta } from "@/lib/data/media-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function extractMediaId(filenameParam: string): string {
  // Strip optional extension like ".mp4", ".webp", ".jpg"
  return filenameParam.replace(/\.[a-zA-Z0-9]+$/, "");
}

export async function HEAD(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const mediaId = extractMediaId(decodeURIComponent(filename));
    const meta = await getMediaMeta(mediaId);
    if (!meta || meta.totalSize <= 0) {
      return new NextResponse(null, {
        status: 404,
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
    return new NextResponse(null, {
      status: 200,
      headers: {
        "Content-Type": meta.mimeType,
        "Content-Length": String(meta.totalSize),
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch {
    return new NextResponse(null, { status: 500 });
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const mediaId = extractMediaId(decodeURIComponent(filename));
    const etag = `"${mediaId}"`;

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "public, max-age=31536000, immutable",
          "CDN-Cache-Control": "public, max-age=31536000, immutable",
          "Vercel-CDN-Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    const meta = await getMediaMeta(mediaId);

    if (!meta || meta.totalSize <= 0) {
      return new NextResponse("Media not found", { status: 404 });
    }

    const cacheHeaders = {
      "Accept-Ranges": "bytes",
      ETag: etag,
      "Cache-Control": "public, max-age=31536000, immutable",
      "CDN-Cache-Control": "public, max-age=31536000, immutable",
      "Vercel-CDN-Cache-Control": "public, max-age=31536000, immutable",
    };

    const totalSize = meta.totalSize;
    const chunkSize = meta.chunkSize || 1536 * 1024;
    const rangeHeader = request.headers.get("range");

    // Standard HTTP Range Support (critical for iOS Safari / Android / Desktop video streaming)
    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = Math.max(0, Number(match[1]));
        const requestedEnd = match[2] ? Number(match[2]) : totalSize - 1;
        // Clamp range slice to ~3.8MB so multi-chunk reads fetch faster while staying below Vercel 4.5MB limit
        const maxWindow = Math.floor(3.8 * 1024 * 1024) - 1;
        const end = Math.min(totalSize - 1, requestedEnd, start + maxWindow);

        if (start >= totalSize || start > end) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${totalSize}` },
          });
        }

        const startChunk = Math.floor(start / chunkSize);
        const endChunk = Math.floor(end / chunkSize);
        const chunkIndices: number[] = [];
        for (let idx = startChunk; idx <= endChunk; idx++) {
          chunkIndices.push(idx);
        }

        const fetchedChunks = await Promise.all(
          chunkIndices.map((idx) => getMediaChunk(mediaId, idx))
        );

        const parts: Buffer[] = [];
        for (let i = 0; i < chunkIndices.length; i++) {
          const idx = chunkIndices[i];
          const chunkBuf = fetchedChunks[i];
          if (!chunkBuf) {
            return new NextResponse("Missing media chunk", { status: 404 });
          }
          const chunkStartByte = idx * chunkSize;
          const sliceStart = Math.max(0, start - chunkStartByte);
          const sliceEnd = Math.min(chunkBuf.length, end - chunkStartByte + 1);
          if (sliceEnd > sliceStart) {
            parts.push(chunkBuf.subarray(sliceStart, sliceEnd));
          }
        }

        const combined = Buffer.concat(parts);
        return new NextResponse(combined, {
          status: 206,
          headers: {
            "Content-Type": meta.mimeType,
            "Content-Range": `bytes ${start}-${end}/${totalSize}`,
            "Content-Length": String(combined.length),
            ...cacheHeaders,
          },
        });
      }
    }

    // Fast path for single-chunk images/videos
    if (meta.chunkCount === 1) {
      const singleBuf = await getMediaChunk(mediaId, 0);
      if (!singleBuf) {
        return new NextResponse("Missing media chunk", { status: 404 });
      }
      return new NextResponse(new Uint8Array(singleBuf), {
        status: 200,
        headers: {
          "Content-Type": meta.mimeType,
          "Content-Length": String(singleBuf.length),
          ...cacheHeaders,
        },
      });
    }

    // Multi-chunk streaming
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for (let idx = 0; idx < meta.chunkCount; idx++) {
            const chunkBuf = await getMediaChunk(mediaId, idx);
            if (!chunkBuf) break;
            controller.enqueue(new Uint8Array(chunkBuf));
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": meta.mimeType,
        "Content-Length": String(totalSize),
        ...cacheHeaders,
      },
    });
  } catch (error) {
    console.error("Error streaming media:", error);
    return new NextResponse("Failed to load media", { status: 500 });
  }
}
