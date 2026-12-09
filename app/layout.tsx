import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { CORE_SEO_KEYWORDS, SITE_URL } from "@/lib/seo/metadata";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { LocalizationProvider } from "@/context/LocalizationContext";
import { CartProvider } from "@/context/CartContext";
import { AuthProvider } from "@/context/AuthContext";
import { AntiInspectSecurity } from "@/components/security/AntiInspectSecurity";
import { SessionTracker } from "@/components/analytics/SessionTracker";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Light in Motion — Ambient Lighting, Monitor Backlight & TV Screen Sync",
  description:
    "Shop premium ambient light systems, monitor backlights, TV screen sync hardware, HDMI sync boxes, RGB strip lights, and ambient desk lamps across India.",
  applicationName: "LIGHTINMOTION",
  keywords: CORE_SEO_KEYWORDS,
  authors: [{ name: "Light in Motion", url: SITE_URL }],
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    url: "https://lightinmotionofficial.com",
    siteName: "LIGHTINMOTION",
    title: "Light in Motion — A Cinema Experience at Home",
    description:
      "Premium ambient lighting systems for gaming, monitors, TVs, and home theaters.",
    images: [
      {
        url: "/icon-512.png",
        width: 512,
        height: 512,
        alt: "LIGHTINMOTION Logo",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Light in Motion — A Cinema Experience at Home",
    description:
      "Premium ambient lighting systems for gaming, monitors, TVs, and home theaters.",
    images: ["/icon-512.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["Organization", "Store"],
      name: "LIGHTINMOTION",
      alternateName: ["Light in Motion", "LightinMotion Official"],
      url: SITE_URL,
      description:
        "India's ambient lighting hardware brand for real-time monitor backlights, TV screen sync lights, cloud lights, RGB strips, and gaming desk setups.",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/icon-512.png`,
        width: 512,
        height: 512,
      },
      priceRange: "₹₹",
    },
    {
      "@type": "WebSite",
      name: "LIGHTINMOTION",
      alternateName: ["lightinmotionofficial.com", "Light in Motion"],
      url: SITE_URL,
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/store?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export const viewport: Viewport = {
  themeColor: "#F7F7F7",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body
        className={`${inter.className} min-h-screen text-black antialiased bg-[#f7f7f7]`}
        style={{
          backgroundImage: "url('/textures/crumpled-paper.jpg')",
          backgroundRepeat: "repeat",
          backgroundSize: "850px 850px",
        }}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <AuthProvider>
          <LocalizationProvider>
            <CartProvider>
              <AntiInspectSecurity />
              <SessionTracker />
              <SiteHeader overlay={true} />
              <main className="relative z-10">{children}</main>
              <SiteFooter />
            </CartProvider>
          </LocalizationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
