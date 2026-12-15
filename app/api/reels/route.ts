import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getAllMergedProducts, resolveCanonicalId } from "@/lib/data/custom-catalog-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export interface ReelData {
  id: string;
  filename: string;
  src: string;
  title: string;
  badge?: "FEATURED" | "TOP SELLING" | "TRENDING" | "NEW";
  productTitle: string;
  productSlug: string;
  productImage: string;
  instagramUrl?: string;
}

const DEFAULT_METADATA: Record<string, Partial<ReelData>> = {
  "instagram-reel-1.mp4": {
    title: "LightinMotion Gaming Sync Setup",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DdlxarRgn2s/",
  },
  "instagram-reel-2.mp4": {
    title: "Gaming Monitor Sync by @playrigx",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Dgm598YJ7p8/",
  },
  "instagram-reel-3.mp4": {
    title: "LightinMotion TV Sync Ambient Setup",
    badge: "TRENDING",
    productTitle: "LightinMotion TV Backlight",
    productSlug: "tv-backlight",
    productImage: "/products/tv-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DbKqkjayGau/",
  },
  "instagram-reel-4.mp4": {
    title: "Monitor Sync Lights by @destinyonapc",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DfSCcTaKRgd/",
  },
  "instagram-reel-5.mp4": {
    title: "Ambient Setup Transformation by @chirag.ackerman",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DeCC4DbCWXs/",
  },
  "instagram-reel-6.mp4": {
    title: "RDR2 Gaming Sync by @pulkiitsaboo",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DbyAFnpv6eH/",
  },
  "instagram-reel-7.mp4": {
    title: "Anime Night Scene Sync Showcase",
    badge: "NEW",
    productTitle: "LightinMotion TV Backlight",
    productSlug: "tv-backlight",
    productImage: "/products/tv-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Df34HNCPACU/",
  },
  "instagram-reel-8.mp4": {
    title: "Desk Lighting Setup by @deskify._",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DgfHaj9hlJI/",
  },
  "instagram-reel-9.mp4": {
    title: "Clean Aesthetic Desk Setup Showcase",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DgZaQDdzlyk/",
  },
  "instagram-reel-10.mp4": {
    title: "Real-Time Display Sync by Samarth Deore",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DdMW8MOovOw/",
  },
  "instagram-reel-11.mp4": {
    title: "Ambient Cloud Ceiling Light Setup",
    badge: "FEATURED",
    productTitle: "LightinMotion Cloud Lights",
    productSlug: "cloudlights",
    productImage: "/products/cloudlights/main.jpg",
    instagramUrl: "https://www.instagram.com/reel/DdggLwpSxaT/",
  },
  "instagram-reel-12.mp4": {
    title: "Screen Sync Setup by M Visuals",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DfZLqx1P5xq/",
  },
  "instagram-reel-13.mp4": {
    title: "Gaming Room Sync Setup by Chirag",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DcgPqo3iGsn/",
  },
  "instagram-reel-14.mp4": {
    title: "Anime Monitor Sync Setup by Guneet Singh",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DfbrAFDhy_f/",
  },
  "instagram-reel-15.mp4": {
    title: "Real-Time RGB Sync Setup by @reckneo_ig",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DVX5tQWD2bK/",
  },
  "instagram-reel-16.mp4": {
    title: "LightinMotion TV Screen Sync Ambient Showcase",
    badge: "TRENDING",
    productTitle: "LightinMotion TV Backlight",
    productSlug: "tv-backlight",
    productImage: "/products/tv-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Dg2bmyHyXhq/",
  },
  "instagram-reel-17.mp4": {
    title: "PC Display Sync Vibe by M Visuals",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Dg438_HosPO/",
  },
};

export async function GET() {
  try {
    const reelsDir = path.join(process.cwd(), "public", "reels");

    if (!fs.existsSync(reelsDir)) {
      fs.mkdirSync(reelsDir, { recursive: true });
    }

    const files = fs.readdirSync(reelsDir);
    const videoExtensions = [".mp4", ".webm", ".mov", ".m4v", ".ogv"];
    const videoFiles = files
      .filter((file) => videoExtensions.includes(path.extname(file).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));

    const liveProducts = await getAllMergedProducts();
    const productById = new Map(liveProducts.map((p) => [resolveCanonicalId(p.id), p]));

    const reels: ReelData[] = videoFiles.map((filename, index) => {
      const ext = path.extname(filename);
      const rawName = path.basename(filename, ext);
      const cleanTitle = rawName
        .replace(/[-_]/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());

      const meta = DEFAULT_METADATA[filename] || {};
      const productSlug = meta.productSlug || "cloudlights";
      const liveProd = productById.get(resolveCanonicalId(productSlug));

      const badges: ("FEATURED" | "TOP SELLING" | "TRENDING" | "NEW")[] = [
        "FEATURED",
        "TOP SELLING",
        "TRENDING",
        "NEW",
      ];
      const autoBadge = badges[index % badges.length];

      const liveImgs = liveProd?.images?.filter(Boolean) || [];
      const liveImage = liveImgs[0] || liveProd?.video;

      return {
        id: rawName,
        filename,
        src: `/reels/${filename}`,
        title: meta.title || cleanTitle,
        badge: meta.badge || autoBadge,
        productTitle: liveProd?.title || meta.productTitle || cleanTitle,
        productSlug,
        productImage: liveImage || meta.productImage || "/logo.png",
        instagramUrl: meta.instagramUrl,
      };
    });

    return NextResponse.json(
      { success: true, reels },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
