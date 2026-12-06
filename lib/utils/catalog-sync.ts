import { DetailedProduct, PRODUCT_CATALOG } from "@/lib/data/product-catalog";
import { getAllMediaFromDB, deleteMediaFromDB, saveMediaToDB } from "./media-db";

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

const MEDIA_CHUNK_SIZE = 768 * 1024; // 750 KB per chunk for reliable Postgres storage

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

const VIDEO_EXT_REGEX = /\.(mp4|mov|webm|m4v|mkv|avi|3gp|wmv|flv|mpeg|mpg)(\?|$)/i;
const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif|svg)(\?|$)/i;

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || VIDEO_EXT_REGEX.test(file.name || "");
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || IMAGE_EXT_REGEX.test(file.name || "");
}

export function inferVideoMimeType(file: File): string {
  if (file.type && file.type.startsWith("video/")) return file.type;
  const lower = (file.name || "").toLowerCase();
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mkv")) return "video/x-matroska";
  return "video/mp4";
}

export function isVideoUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith("data:video/") ||
    VIDEO_EXT_REGEX.test(url) ||
    url.includes("/videos/") ||
    url.includes("/video/upload/")
  );
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(",");
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "application/octet-stream";
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export async function uploadBlobToMediaApi(
  blob: Blob,
  filename: string,
  mimeType: string,
  onProgress?: (pct: number) => void
): Promise<{ url: string; persistedToCloud: boolean }> {
  const totalSize = blob.size;
  const mediaId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (totalSize <= MEDIA_CHUNK_SIZE) {
    const fd = new FormData();
    fd.append("action", "single");
    fd.append("mediaId", mediaId);
    fd.append("filename", filename);
    fd.append("mimeType", mimeType);
    fd.append("file", blob, filename);

    const res = await fetch("/api/media", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok || !data?.success || !data?.url) {
      throw new Error(data?.error || "Single media upload failed");
    }
    onProgress?.(100);
    return { url: data.url, persistedToCloud: Boolean(data.persistedToCloud) };
  }

  const chunkCount = Math.ceil(totalSize / MEDIA_CHUNK_SIZE);
  const initRes = await fetch("/api/media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "init",
      mediaId,
      filename,
      mimeType,
      totalSize,
      chunkCount,
      chunkSize: MEDIA_CHUNK_SIZE,
    }),
  });
  const initData = await initRes.json();
  if (!initRes.ok || !initData?.success || !initData?.url) {
    throw new Error(initData?.error || "Failed to initialize chunked upload");
  }

  let persisted = Boolean(initData.persistedToCloud);
  for (let idx = 0; idx < chunkCount; idx++) {
    const start = idx * MEDIA_CHUNK_SIZE;
    const end = Math.min(totalSize, start + MEDIA_CHUNK_SIZE);
    const slice = blob.slice(start, end, mimeType);

    let uploadedChunk = false;
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const fd = new FormData();
        fd.append("action", "chunk");
        fd.append("mediaId", mediaId);
        fd.append("chunkIndex", String(idx));
        fd.append("chunk", slice, `${filename}.part${idx}`);

        const chunkRes = await fetch("/api/media", { method: "POST", body: fd });
        const rawText = await chunkRes.text();
        let chunkData: { success?: boolean; persistedToCloud?: boolean; error?: string } | null = null;
        try {
          chunkData = rawText ? JSON.parse(rawText) : null;
        } catch {
          chunkData = null;
        }
        if (!chunkRes.ok || !chunkData?.success) {
          throw new Error(
            chunkData?.error ||
              `Chunk ${idx + 1}/${chunkCount} failed (HTTP ${chunkRes.status})`
          );
        }
        persisted = persisted && Boolean(chunkData.persistedToCloud);
        uploadedChunk = true;
        break;
      } catch (err) {
        lastError = err as Error;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
      }
    }

    if (!uploadedChunk) {
      throw lastError || new Error(`Failed uploading chunk ${idx + 1}/${chunkCount}`);
    }
    onProgress?.(Math.round(((idx + 1) / chunkCount) * 100));
  }

  return { url: initData.url, persistedToCloud: persisted };
}

async function rescueMediaFromBrowserCache(url: string): Promise<Blob | null> {
  const candidates = [url];
  if (!isVideoUrl(url)) {
    const encoded = encodeURIComponent(url);
    candidates.push(`/_next/image?url=${encoded}&w=1080&q=75`, `/_next/image?url=${encoded}&w=640&q=75`);
  }
  for (const cand of candidates) {
    try {
      const res = await fetch(cand, { cache: "only-if-cached", mode: "same-origin" });
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 0) {
          return blob;
        }
      }
    } catch {
      // not in browser cache
    }
  }
  return null;
}

export async function ensureCloudMediaUrl(
  url: string,
  suggestedName = "product-media"
): Promise<string> {
  if (!url) return url;

  if (url.startsWith("/api/media/")) {
    try {
      const checkRes = await fetch(
        `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`,
        { method: "HEAD", cache: "no-store" }
      );
      if (checkRes.ok) {
        return url;
      }
    } catch {
      // continue to rescue check
    }

    const cachedBlob = await rescueMediaFromBrowserCache(url);
    if (cachedBlob) {
      const isVid = cachedBlob.type.startsWith("video/") || isVideoUrl(url);
      const ext = isVid ? "mp4" : "webp";
      try {
        const uploaded = await uploadBlobToMediaApi(
          cachedBlob,
          `${suggestedName}.${ext}`,
          cachedBlob.type || (isVid ? "video/mp4" : "image/webp")
        );
        if (uploaded.persistedToCloud && uploaded.url) {
          return uploaded.url;
        }
      } catch (err) {
        console.warn("Could not migrate cached media to cloud:", err);
      }
    }
    return "";
  }

  if (!url.startsWith("data:")) {
    return url;
  }

  const blob = dataUrlToBlob(url);
  if (!blob) return url;

  const isVid = blob.type.startsWith("video/");
  const ext = isVid ? "mp4" : "webp";
  const filename = `${suggestedName}.${ext}`;

  try {
    const uploaded = await uploadBlobToMediaApi(
      blob,
      filename,
      blob.type || (isVid ? "video/mp4" : "image/webp")
    );
    if (uploaded.persistedToCloud && uploaded.url) {
      return uploaded.url;
    }
  } catch (err) {
    console.warn("Could not promote data URL to /api/media:", err);
  }
  return url;
}

let cachedCatalogResult: SyncedCatalogResult | null = null;
let cachedCatalogTimestamp = 0;
let inflightCatalogPromise: Promise<SyncedCatalogResult> | null = null;
const CATALOG_CACHE_TTL_MS = 12_000;

export function invalidateCatalogCache(): void {
  cachedCatalogResult = null;
  cachedCatalogTimestamp = 0;
}

export async function fetchSyncedCatalog(forceRefresh = false): Promise<SyncedCatalogResult> {
  if (
    !forceRefresh &&
    cachedCatalogResult &&
    Date.now() - cachedCatalogTimestamp < CATALOG_CACHE_TTL_MS
  ) {
    return cachedCatalogResult;
  }

  if (!forceRefresh && inflightCatalogPromise) {
    return inflightCatalogPromise;
  }

  const run = async (): Promise<SyncedCatalogResult> => {
  let serverProducts: DetailedProduct[] = [];
  let serverOverrides: Record<string, CatalogOverrideRecord> = {};
  let serverCustomProducts: DetailedProduct[] = [];
  let serverDeletedIds: string[] = [];

  let fetchedFromServer = false;
  try {
    const res = await fetch(`/api/products?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.success) {
        fetchedFromServer = true;
        serverProducts = Array.isArray(data.products) ? data.products : [];
        serverOverrides = data.overrides || {};
        serverCustomProducts = Array.isArray(data.customProducts) ? data.customProducts : [];
        serverDeletedIds = Array.isArray(data.deletedIds) ? data.deletedIds : [];
      }
    }
  } catch {
    // non-fatal, fallback to local caches + base catalog
  }

  if (fetchedFromServer && serverProducts.length > 0) {
    const mergedOverrides: Record<string, CatalogOverrideRecord> = {};
    for (const p of serverProducts) {
      mergedOverrides[p.id] = {
        ...(serverOverrides[p.id] || {}),
        images: p.images,
        video: p.video,
      };
      if (p.slug && p.slug !== p.id) {
        mergedOverrides[p.slug] = mergedOverrides[p.id];
      }
    }
    const finalResult: SyncedCatalogResult = {
      products: serverProducts,
      overrides: mergedOverrides,
      deletedIds: serverDeletedIds,
    };
    cachedCatalogResult = finalResult;
    cachedCatalogTimestamp = Date.now();
    return finalResult;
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

    const primaryOv = locTs > srvTs ? { ...srvOv, ...locOv } : { ...locOv, ...srvOv };

    let finalImages = primaryOv.images !== undefined ? primaryOv.images : baseProd.images;
    let finalVideo = primaryOv.video !== undefined ? primaryOv.video : baseProd.video;

    if (idbMedia && idbTs > srvTs) {
      if (idbMedia.images !== undefined) finalImages = idbMedia.images;
      if (idbMedia.video !== undefined) finalVideo = idbMedia.video;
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

  const finalResult: SyncedCatalogResult = {
    products: mergedProducts,
    overrides: mergedOverrides,
    deletedIds: Array.from(deletedSet),
  };
  cachedCatalogResult = finalResult;
  cachedCatalogTimestamp = Date.now();
  return finalResult;
  };

  inflightCatalogPromise = run().finally(() => {
    inflightCatalogPromise = null;
  });
  return inflightCatalogPromise;
}

// Recover cached media or upload pending data URLs, and clean dead /api/media references
export async function syncLocalCatalogToCloud(): Promise<{
  syncedCount: number;
  persistedToCloud: boolean;
}> {
  if (typeof window === "undefined") {
    return { syncedCount: 0, persistedToCloud: false };
  }

  let serverOverrides: Record<string, CatalogOverrideRecord> = {};
  try {
    const res = await fetch(`/api/products?t=${Date.now()}`, { cache: "no-store" });
    const data = await res.json();
    if (data?.success) {
      serverOverrides = data.overrides || {};
    }
  } catch {
    return { syncedCount: 0, persistedToCloud: false };
  }

  let localOverrides: Record<string, CatalogOverrideRecord> = {};
  try {
    const raw = localStorage.getItem("lim_catalog_overrides_v1");
    if (raw) localOverrides = JSON.parse(raw) || {};
  } catch {}

  let mediaMap: Record<string, { images?: string[]; video?: string; updatedAt?: number }> = {};
  try {
    mediaMap = (await getAllMediaFromDB()) as any;
  } catch {}

  const candidateIds = new Set<string>([
    ...Object.keys(serverOverrides).map(resolveClientCanonicalId),
    ...Object.keys(localOverrides).map(resolveClientCanonicalId),
    ...Object.keys(mediaMap).map(resolveClientCanonicalId),
  ]);

  let syncedCount = 0;
  let allPersisted = true;
  let localModified = false;

  for (const id of candidateIds) {
    const srv = serverOverrides[id];
    const loc = localOverrides[id] || {};
    const idb = mediaMap[id] || {};
    const baseProd = PRODUCT_CATALOG[id];

    const candidateImages = srv?.images ?? idb.images ?? loc.images;
    const candidateVideo = srv?.video ?? idb.video ?? loc.video;

    const hasMediaToCheck =
      Boolean(candidateVideo && (candidateVideo.startsWith("data:") || candidateVideo.startsWith("/api/media/"))) ||
      Boolean(
        Array.isArray(candidateImages) &&
          candidateImages.some((img) => img.startsWith("data:") || img.startsWith("/api/media/"))
      );

    if (!hasMediaToCheck && srv) continue;
    if (!hasMediaToCheck && !srv && !loc.title && !loc.basePriceInINR && !loc.variants) continue;

    const resolvedImages = candidateImages
      ? (
          await Promise.all(
            candidateImages.map((img, i) => ensureCloudMediaUrl(img, `${id}-img-${i}`))
          )
        ).filter((u) => Boolean(u))
      : undefined;

    const resolvedVideoRaw = candidateVideo
      ? await ensureCloudMediaUrl(candidateVideo, `${id}-video`)
      : undefined;
    const resolvedVideo = resolvedVideoRaw || baseProd?.video || undefined;

    const finalImages =
      resolvedImages && resolvedImages.length > 0
        ? Array.from(new Set(resolvedImages))
        : baseProd?.images;

    const changedImages =
      JSON.stringify(finalImages || []) !== JSON.stringify(srv?.images || []);
    const changedVideo = (resolvedVideo || "") !== (srv?.video || "");

    // Clean stale local caches when server has nothing and nothing could be rescued
    if (!srv && !changedImages && !changedVideo) {
      if (localOverrides[id]) {
        delete localOverrides[id];
        localModified = true;
      }
      await deleteMediaFromDB(id);
      continue;
    }

    if (srv && !changedImages && !changedVideo) {
      continue;
    }

    const updates: Record<string, unknown> = {
      ...(srv || loc),
      updatedAt: Date.now(),
    };
    if (finalImages !== undefined) updates.images = finalImages;
    if (resolvedVideo !== undefined) {
      updates.video = resolvedVideo;
    } else if (changedVideo) {
      updates.video = "";
    }

    try {
      const postRes = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: id, updates }),
      });
      const postJson = await postRes.json();
      if (postJson?.persistedToCloud) {
        if (
          (finalImages || []).some((u) => u.startsWith("/api/media/")) ||
          (resolvedVideo || "").startsWith("/api/media/")
        ) {
          syncedCount += 1;
        }
        localOverrides[id] = { ...(loc || {}), ...updates } as CatalogOverrideRecord;
        localModified = true;
        await saveMediaToDB(id, {
          images: finalImages,
          video: resolvedVideo,
        });
      } else {
        allPersisted = false;
      }
    } catch {
      allPersisted = false;
    }
  }

  if (localModified) {
    try {
      localStorage.setItem("lim_catalog_overrides_v1", JSON.stringify(localOverrides));
    } catch {}
    broadcastCatalogUpdate({ fullSync: true });
  }

  return { syncedCount, persistedToCloud: allPersisted };
}

export function broadcastCatalogUpdate(detail?: unknown): void {
  invalidateCatalogCache();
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
  let lastNotify = Date.now();
  const throttledRefresh = () => {
    if (Date.now() - lastNotify < 20_000) return;
    lastNotify = Date.now();
    invalidateCatalogCache();
    callback();
  };

  const onFocus = () => throttledRefresh();
  const onVisibility = () => {
    if (document.visibilityState === "visible") throttledRefresh();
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

export function compressImageToDataUrl(
  file: File,
  maxDim = 1400,
  quality = 0.82
): Promise<{ dataUrl: string; blob: Blob | null }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new window.Image();
      img.onerror = () => resolve({ dataUrl: rawUrl, blob: file });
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
          if (!ctx) return resolve({ dataUrl: rawUrl, blob: file });
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (outBlob) => {
              const dataUrl = canvas.toDataURL("image/webp", quality);
              resolve({ dataUrl, blob: outBlob || file });
            },
            "image/webp",
            quality
          );
        } catch {
          resolve({ dataUrl: rawUrl, blob: file });
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function optimizeLargeVideoForWeb(
  file: File,
  onProgress?: (pct: number) => void
): Promise<File> {
  // Only compress very large raw videos (> 35 MB) so 1080p uploads keep crisp clarity
  if (typeof window === "undefined" || file.size <= 35 * 1024 * 1024) {
    return file;
  }
  if (typeof MediaRecorder === "undefined" || !("captureStream" in HTMLVideoElement.prototype)) {
    return file;
  }

  const mimeCandidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!chosenMime) return file;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    let finished = false;
    const cleanup = (outFile: File) => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(objectUrl);
      resolve(outFile);
    };

    const hardTimeout = setTimeout(() => cleanup(file), 45_000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = objectUrl;

    video.onerror = () => {
      clearTimeout(hardTimeout);
      cleanup(file);
    };

    video.onloadedmetadata = () => {
      const duration = video.duration;
      // Only optimize short-to-medium clips (<= 45s) in real time so UX stays fast
      if (!duration || !Number.isFinite(duration) || duration > 45) {
        clearTimeout(hardTimeout);
        cleanup(file);
        return;
      }

      try {
        const scale = Math.min(1, 1920 / Math.max(video.videoWidth || 1920, video.videoHeight || 1080));
        const targetW = Math.max(2, Math.round(((video.videoWidth || 1920) * scale) / 2) * 2);
        const targetH = Math.max(2, Math.round(((video.videoHeight || 1080) * scale) / 2) * 2);

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx || typeof canvas.captureStream !== "function") {
          clearTimeout(hardTimeout);
          cleanup(file);
          return;
        }

        const videoStream = canvas.captureStream(30);
        const sourceStream = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
        const combinedStream = new MediaStream([
          ...videoStream.getVideoTracks(),
          ...(sourceStream ? sourceStream.getAudioTracks() : []),
        ]);

        const recorder = new MediaRecorder(combinedStream, {
          mimeType: chosenMime,
          videoBitsPerSecond: 5_000_000,
          audioBitsPerSecond: 128_000,
        });

        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = () => {
          clearTimeout(hardTimeout);
          cleanup(file);
        };
        recorder.onstop = () => {
          clearTimeout(hardTimeout);
          const baseMime = chosenMime.split(";")[0];
          const blob = new Blob(chunks, { type: baseMime });
          if (blob.size > 50_000 && blob.size < file.size * 0.75) {
            const ext = baseMime.includes("mp4") ? "mp4" : "webm";
            const optName = file.name.replace(/\.[^.]+$/, `.${ext}`);
            cleanup(new File([blob], optName, { type: baseMime }));
          } else {
            cleanup(file);
          }
        };

        let rafId = 0;
        const draw = () => {
          if (finished || video.paused || video.ended) return;
          ctx.drawImage(video, 0, 0, targetW, targetH);
          if (duration > 0) {
            onProgress?.(Math.min(35, Math.round((video.currentTime / duration) * 35)));
          }
          rafId = requestAnimationFrame(draw);
        };

        video.onended = () => {
          cancelAnimationFrame(rafId);
          if (recorder.state !== "inactive") recorder.stop();
        };

        recorder.start(250);
        video.play().then(() => {
          rafId = requestAnimationFrame(draw);
        }).catch(() => {
          clearTimeout(hardTimeout);
          if (recorder.state !== "inactive") recorder.stop();
          cleanup(file);
        });
      } catch {
        clearTimeout(hardTimeout);
        cleanup(file);
      }
    };
  });
}

export async function uploadProductMediaFile(
  file: File,
  options?: {
    onProgress?: (pct: number) => void;
    allowInlineFallback?: boolean;
  }
): Promise<{
  url: string;
  isVideo: boolean;
  uploadedToCloudCdn: boolean;
  needsCdnForMobile?: boolean;
}> {
  const isVideo = isVideoFile(file);
  const allowInlineFallback = options?.allowInlineFallback !== false;

  const uploadReadyFile = isVideo
    ? await optimizeLargeVideoForWeb(file, options?.onProgress)
    : file;

  // 1. Check external CDN (Supabase Storage / Cloudinary / Vercel Blob) if configured
  try {
    const infoRes = await fetch(
      `/api/upload?filename=${encodeURIComponent(uploadReadyFile.name)}&contentType=${encodeURIComponent(uploadReadyFile.type || "application/octet-stream")}`,
      { cache: "no-store" }
    );
    const info = await infoRes.json();

    if (info?.provider === "supabase-storage" && info.uploadUrl && info.publicUrl) {
      const putRes = await fetch(info.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": uploadReadyFile.type || (isVideo ? "video/mp4" : "image/webp"),
          "x-upsert": "true",
        },
        body: uploadReadyFile,
      });
      if (putRes.ok) {
        options?.onProgress?.(100);
        return { url: info.publicUrl, isVideo, uploadedToCloudCdn: true };
      }
    }

    if (info?.provider === "cloudinary" && info.cloudName && info.signature) {
      const form = new FormData();
      form.append("file", uploadReadyFile);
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
        options?.onProgress?.(100);
        return { url: upJson.secure_url, isVideo, uploadedToCloudCdn: true };
      }
    }

    if (info?.provider === "vercel-blob") {
      const { upload: uploadToVercelBlob } = await import("@vercel/blob/client");
      const safeName = (uploadReadyFile.name || (isVideo ? "video.mp4" : "image.webp")).replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );
      const blob = await uploadToVercelBlob(`products/${safeName}`, uploadReadyFile, {
        access: "public",
        handleUploadUrl: "/api/upload",
        multipart: uploadReadyFile.size > 4 * 1024 * 1024,
        onUploadProgress: (ev) => {
          options?.onProgress?.(Math.min(100, Math.round(ev.percentage)));
        },
      });
      if (blob?.url) {
        options?.onProgress?.(100);
        return { url: blob.url, isVideo, uploadedToCloudCdn: true };
      }
    }
  } catch {
    // Continue to PostgreSQL chunked media upload
  }

  // 2. Upload compressed image OR chunked video directly into PostgreSQL (/api/media)
  if (!isVideo) {
    const { dataUrl, blob } = await compressImageToDataUrl(uploadReadyFile);
    try {
      const targetBlob = blob || uploadReadyFile;
      const uploaded = await uploadBlobToMediaApi(
        targetBlob,
        uploadReadyFile.name.replace(/\.[^.]+$/, ".webp"),
        targetBlob.type || "image/webp",
        options?.onProgress
      );
      if (uploaded.persistedToCloud && uploaded.url) {
        return { url: uploaded.url, isVideo: false, uploadedToCloudCdn: true };
      }
    } catch (err) {
      if (!allowInlineFallback) {
        throw err instanceof Error ? err : new Error("Cloud image upload failed");
      }
    }
    if (!allowInlineFallback) {
      throw new Error("Could not persist image to cloud storage.");
    }
    return { url: dataUrl, isVideo: false, uploadedToCloudCdn: false };
  }

  // Video upload via 1.5MB chunks into Postgres
  const videoMime = inferVideoMimeType(uploadReadyFile);
  try {
    const uploaded = await uploadBlobToMediaApi(
      uploadReadyFile,
      uploadReadyFile.name || "review-video.mp4",
      videoMime,
      options?.onProgress
    );
    if (uploaded.persistedToCloud && uploaded.url) {
      return { url: uploaded.url, isVideo: true, uploadedToCloudCdn: true };
    }
    if (!allowInlineFallback) {
      throw new Error("Video upload did not persist to cloud storage.");
    }
  } catch (err) {
    console.warn("Chunked PostgreSQL video upload warning:", err);
    if (!allowInlineFallback) {
      throw err instanceof Error ? err : new Error("Video upload failed");
    }
  }

  // Final local fallback if offline/DB unavailable
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read video file"));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(uploadReadyFile);
  });

  return {
    url: dataUrl,
    isVideo: true,
    uploadedToCloudCdn: false,
    needsCdnForMobile: dataUrl.length > 3 * 1024 * 1024,
  };
}
