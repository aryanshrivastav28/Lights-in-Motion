import type { MetadataRoute } from "next";
import { PRODUCT_CATALOG } from "@/lib/data/product-catalog";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://lightinmotionofficial.com";
  const now = new Date();

  const staticRoutes = [
    "",
    "/store",
    "/setup-guide",
    "/about",
    "/track",
    "/affiliate",
    "/reseller",
    "/policy/privacy",
    "/policy/returns",
    "/policy/shipping",
    "/policy/terms",
    "/policy/warranty",
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/store" ? ("daily" as const) : ("weekly" as const),
    priority: route === "" ? 1.0 : route === "/store" ? 0.9 : 0.7,
  }));

  const uniqueSlugs = Array.from(
    new Set(Object.values(PRODUCT_CATALOG).map((p) => p.slug || p.id))
  );

  const productRoutes = uniqueSlugs.map((slug) => ({
    url: `${baseUrl}/products/${slug}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.85,
  }));

  return [...staticRoutes, ...productRoutes];
}
