import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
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
  metadataBase: new URL("https://lightinmotionofficial.com"),
  title: "Light in Motion — A Cinema Experience at Home",
  description:
    "Premium ambient lighting systems for gaming, monitors, TVs, and home theaters.",
  applicationName: "LIGHTINMOTION",
  keywords: [
    "Light in Motion",
    "LIGHTINMOTION",
    "ambient lighting",
    "cinema experience",
    "gaming setup",
    "monitor backlights",
    "TV backlight sync",
  ],
  authors: [{ name: "Light in Motion", url: "https://lightinmotionofficial.com" }],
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
      { url: "/favicon.ico?v=3", sizes: "48x48" },
      { url: "/icon-48.png?v=3", sizes: "48x48", type: "image/png" },
      { url: "/icon-96.png?v=3", sizes: "96x96", type: "image/png" },
      { url: "/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=3",
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "LIGHTINMOTION",
      alternateName: "Light in Motion",
      url: "https://lightinmotionofficial.com",
      logo: {
        "@type": "ImageObject",
        url: "https://lightinmotionofficial.com/icon-512.png",
        width: 512,
        height: 512,
      },
    },
    {
      "@type": "WebSite",
      name: "LIGHTINMOTION",
      alternateName: "lightinmotionofficial.com",
      url: "https://lightinmotionofficial.com",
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
