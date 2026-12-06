import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/favicon.ico",
          "/icon-48.png",
          "/icon-96.png",
          "/icon-192.png",
          "/icon-512.png",
          "/logo.png",
          "/apple-icon.png",
        ],
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: "https://lightinmotionofficial.com/sitemap.xml",
  };
}
