import { DetailedProduct, PRODUCT_CATALOG } from "@/lib/data/product-catalog";
import { getAllMediaFromDB, deleteMediaFromDB } from "./media-db";

export interface CatalogOverrideRecord extends Partial<DetailedProduct> {
  updatedAt?: number;
}

export interface SyncedCatalogResult {
  products: DetailedProduct[];
  overrides: Record<string, CatalogOverrideRecord>;
  deletedIds: string[];
}

const ALIAS_MAP: Record<string, string> = {
  "cloud-lights": "cloudlights",
  "custom-sync-lights": "custom-strip-light",
  "hdmi-sync-box": "sync-box",
};

export function resolveClientCanonicalId(idOrSlug: string): string {
  const lower = (idOrSlug || "").toLowerCase();
  if (ALIAS_MAP[lower]) return ALIAS_MAP[lower];
  const base = PRODUCT_CATALOG[idOrSlug] || PRODUCT_CATALOG[lower];
  return base ? base.id : idOrSlug;
}

export function getBaseUniqueProducts(): DetailedProduct[] {
  return Object.values(PRODUCT_CATALOG).filter(
    (product, index, self) => self.findIndex((p) => p.id === product.id) === index
  );
}

export async function fetchSyncedCatalog(): Promise<SyncedCatalogResult> {
  let serverOverrides: Record<string, CatalogOverrideRecord> = {};
  let serverCustomProducts: DetailedProduct[] = [];
  let serverDeletedIds: string[] = [];

  try {
    const res = await fetch(`/api/products?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.success) {
        serverOverrides = data.overrides || {};
        serverCustomProducts = Array.isArray(data.customProducts) ? data.customProducts : [];
        serverDeletedIds = Array.isArray(data.deletedIds) ? data.deletedIds : [];
      }
    }
  } catch {
    // non-fatal, fallback to local caches + base catalog
  }

  let localOverrides: Record<string, CatalogOverrideRecord> = {};
  let localCustomProducts: DetailedProduct[] = [];
  let localDeletedIds: string[] = [];

  if (typeof window !== "undefined") {
    try {
      const ovRaw = localStorage.getItem("lim_catalog_overrides_v1");
      if (ovRaw) localOverrides = JSON.parse(ovRaw) || {};
    } catch {}
    try {
      const custRaw = localStorage.getItem("lim_custom_products_v1");
      if (custRaw) localCustomProducts = JSON.parse(custRaw) || [];
    } catch {}
    try {
      const delRaw = localStorage.getItem("lim_deleted_products_v1");
      if (delRaw) localDeletedIds = JSON.parse(delRaw) || [];
    } catch {}
  }

  let mediaMap: Record<string, { images?: string[]; video?: string; updatedAt?: number }> = {};
  try {
    mediaMap = (await getAllMediaFromDB()) as any;
  } catch {}

  const deletedSet = new Set(
    [...serverDeletedIds, ...localDeletedIds].map((id) => resolveClientCanonicalId(id))
  );

  // Combine base catalog + custom products (deduplicated by canonical id)
  const productMap = new Map<string, DetailedProduct>();
  for (const p of getBaseUniqueProducts()) {
    productMap.set(p.id, p);
  }
  for (const cp of [...localCustomProducts, ...serverCustomProducts]) {
    if (cp?.id) {
      productMap.set(resolveClientCanonicalId(cp.id), cp);
    }
  }

  const mergedOverrides: Record<string, CatalogOverrideRecord> = {};
  const mergedProducts: DetailedProduct[] = [];

  for (const [id, baseProd] of productMap.entries()) {
    const canonicalId = resolveClientCanonicalId(id);
    if (deletedSet.has(canonicalId)) continue;

    const srvOv = serverOverrides[canonicalId] || serverOverrides[baseProd.slug] || {};
    const locOv = localOverrides[canonicalId] || localOverrides[baseProd.slug] || {};
    const idbMedia = mediaMap[canonicalId] || mediaMap[baseProd.slug] || {};

    const srvTs = Number(srvOv.updatedAt || 0);
    const locTs = Number(locOv.updatedAt || 0);
    const idbTs = Number(idbMedia.updatedAt || 0);

    // Server override is authoritative across devices unless local browser has a strictly newer edit
    const primaryOv =
      locTs > srvTs ? { ...srvOv, ...locOv } : { ...locOv, ...srvOv };

    let finalImages =
      primaryOv.images !== undefined ? primaryOv.images : baseProd.images;
    let finalVideo =
      primaryOv.video !== undefined ? primaryOv.video : baseProd.video;

    // Overlay IndexedDB video/images ONLY if local DB entry is >= server timestamp or server omitted heavy video
    if (idbMedia) {
      if (idbMedia.images !== undefined && idbTs >= srvTs) {
        finalImages = idbMedia.images;
      }
      if (idbMedia.video !== undefined && (idbTs >= srvTs || (!finalVideo && idbMedia.video))) {
        finalVideo = idbMedia.video;
      }
    }

    const dedupImages = Array.from(new Set(finalImages || []));
    const merged: DetailedProduct = {
      ...baseProd,
      ...primaryOv,
      id: canonicalId,
      images: dedupImages,
      video: finalVideo || undefined,
    };

    mergedOverrides[canonicalId] = { ...primaryOv, images: dedupImages, video: merged.video };
    if (baseProd.slug && baseProd.slug !== canonicalId) {
      mergedOverrides[baseProd.slug] = mergedOverrides[canonicalId];
    }

    mergedProducts.push(merged);
  }

  return {
    products: mergedProducts,
    overrides: mergedOverrides,
    deletedIds: Array.from(deletedSet),
  };
}

export function broadcastCatalogUpdate(detail?: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("lim_catalog_updated", { detail }));
  } catch {}
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel("lim_catalog_sync");
      ch.postMessage({ type: "CATALOG_UPDATED", detail, ts: Date.now() });
      ch.close();
    }
  } catch {}
}

export function subscribeCatalogUpdates(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onCustom = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === "lim_catalog_overrides_v1" ||
      e.key === "lim_custom_products_v1" ||
      e.key === "lim_deleted_products_v1"
    ) {
      callback();
    }
  };
  const onFocus = () => callback();
  const onVisibility = () => {
    if (document.visibilityState === "visible") callback();
  };

  window.addEventListener("lim_catalog_updated", onCustom);
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibility);

  let channel: BroadcastChannel | null = null;
  try {
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel("lim_catalog_sync");
      channel.onmessage = () => callback();
    }
  } catch {}

  return () => {
    window.removeEventListener("lim_catalog_updated", onCustom);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisibility);
    if (channel) channel.close();
  };
}

export async function removeProductEverywhere(productId: string): Promise<void> {
  const canonicalId = resolveClientCanonicalId(productId);
  if (typeof window !== "undefined") {
    try {
      const delRaw = localStorage.getItem("lim_deleted_products_v1");
      const deleted: string[] = delRaw ? JSON.parse(delRaw) : [];
      if (!deleted.includes(canonicalId)) {
        deleted.push(canonicalId);
        localStorage.setItem("lim_deleted_products_v1", JSON.stringify(deleted));
      }

      const custRaw = localStorage.getItem("lim_custom_products_v1");
      if (custRaw) {
        const cust: DetailedProduct[] = JSON.parse(custRaw);
        localStorage.setItem(
          "lim_custom_products_v1",
          JSON.stringify(cust.filter((p) => resolveClientCanonicalId(p.id) !== canonicalId))
        );
      }

      const ovRaw = localStorage.getItem("lim_catalog_overrides_v1");
      if (ovRaw) {
        const ov = JSON.parse(ovRaw);
        delete ov[canonicalId];
        delete ov[productId];
        localStorage.setItem("lim_catalog_overrides_v1", JSON.stringify(ov));
      }
    } catch {}
    await deleteMediaFromDB(canonicalId).catch(() => {});
  }

  try {
    await fetch(`/api/products?id=${encodeURIComponent(canonicalId)}`, { method: "DELETE" });
  } catch {}

  broadcastCatalogUpdate({ deletedId: canonicalId });
}

export function compressImageToDataUrl(file: File, maxDim = 1400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new window.Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(rawUrl);
          ctx.drawImage(img, 0, 0, width, height);
          const webp = canvas.toDataURL("image/webp", quality);
          if (webp && webp.startsWith("data:image/webp")) {
            resolve(webp);
          } else {
            resolve(canvas.toDataURL("image/jpeg", quality));
          }
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadProductMediaFile(file: File): Promise<{
  url: string;
  isVideo: boolean;
  uploadedToCloudCdn: boolean;
  needsCdnForMobile?: boolean;
}> {
  const isVideo = file.type.startsWith("video/");

  // Check available cloud media provider
  try {
    const infoRes = await fetch("/api/upload", { cache: "no-store" });
    const info = await infoRes.json();

    if (info?.provider === "cloudinary" && info.cloudName && info.signature) {
      const form = new FormData();
      form.append("file", file);
      form.append("api_key", info.apiKey);
      form.append("timestamp", String(info.timestamp));
      form.append("folder", info.folder);
      form.append("signature", info.signature);

      const upRes = await fetch(
        `https://api.cloudinary.com/v1_1/${info.cloudName}/auto/upload`,
        { method: "POST", body: form }
      );
      const upJson = await upRes.json();
      if (upRes.ok && upJson?.secure_url) {
        return { url: upJson.secure_url, isVideo, uploadedToCloudCdn: true };
      }
    }

    if (info?.provider === "vercel-blob" && file.size <= 4.2 * 1024 * 1024) {
      const form = new FormData();
      form.append("file", file);
      const upRes = await fetch("/api/upload", { method: "POST", body: form });
      const upJson = await upRes.json();
      if (upRes.ok && upJson?.url) {
        return { url: upJson.url, isVideo, uploadedToCloudCdn: true };
      }
    }
  } catch {
    // Fallback to inline compressed/data URL
  }

  if (!isVideo) {
    const compressedUrl = await compressImageToDataUrl(file);
    return { url: compressedUrl, isVideo: false, uploadedToCloudCdn: false };
  }

  // Video fallback when no Cloud CDN is active
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read video file"));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });

  const isHeavy = dataUrl.length > 3 * 1024 * 1024;
  return {
    url: dataUrl,
    isVideo: true,
    uploadedToCloudCdn: false,
    needsCdnForMobile: isHeavy,
  };
}
