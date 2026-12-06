import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LIGHTINMOTION — Ambient Lighting Store",
    short_name: "LIGHTINMOTION",
    description:
      "Cinema-grade ambient lighting systems, sync boxes, and custom display backlights.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f7f7",
    theme_color: "#000000",
    icons: [
      {
        src: "/icon-48.png",
        sizes: "48x48",
        type: "image/png",
      },
      {
        src: "/icon-96.png",
        sizes: "96x96",
        type: "image/png",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
