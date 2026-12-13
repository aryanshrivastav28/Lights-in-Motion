const FREE_CDN_PUBLIC_BASE =
  "https://cdn.jsdelivr.net/gh/aryanshrivastav28/Lights-in-Motion@main/public";

const CDN_ELIGIBLE_PREFIXES = ["/reels/", "/reviews/videos/", "/textures/"];

/**
 * Offloads heavy static video/poster/texture files onto free zero-egress jsDelivr CDN
 * so free hosting (Vercel Hobby) does not burn its 100GB/mo Fast Data Transfer quota.
 */
export function toFreeCdnAssetUrl(url?: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  if (CDN_ELIGIBLE_PREFIXES.some((prefix) => url.startsWith(prefix))) {
    return `${FREE_CDN_PUBLIC_BASE}${url}`;
  }
  return url;
}

/**
 * Converts a jsDelivr CDN URL back to its origin relative path if CDN fails (e.g. fresh file not yet cached).
 */
export function toLocalAssetFallback(url?: string): string {
  if (!url) return "";
  if (url.startsWith(FREE_CDN_PUBLIC_BASE)) {
    return url.slice(FREE_CDN_PUBLIC_BASE.length) || url;
  }
  return url;
}
