import type { Metadata } from "next";
import type { DetailedProduct } from "@/lib/data/product-catalog";
import type { ExtendedReviewItem } from "@/lib/data/reviews-store";

export const SITE_URL = "https://lightinmotionofficial.com";

export const CORE_SEO_KEYWORDS: string[] = [
  "Light in Motion",
  "LIGHTINMOTION",
  "lightinmotionofficial",
  "ambient light",
  "ambient lighting India",
  "screen sync light",
  "monitor backlight",
  "monitor sync light",
  "PC ambient light",
  "TV backlight sync",
  "HDMI sync box India",
  "RGB gaming light",
  "desk setup lighting",
  "smart LED strip light",
  "bias lighting monitor",
  "cloud ceiling light RGB",
  "ambient desk lamp",
  "gaming room light",
];

function absoluteImageUrl(pathOrUrl?: string): string {
  if (!pathOrUrl) return `${SITE_URL}/icon-512.png`;
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export function buildProductMetadata(product: DetailedProduct): Metadata {
  const slug = product.slug || product.id;
  const canonicalUrl = `${SITE_URL}/products/${slug}`;
  const priceLabel = `₹${(product.basePriceInINR || 0).toLocaleString("en-IN")}`;
  const title = `${product.title} (${priceLabel}) — Ambient Screen Sync Light | LIGHTINMOTION`;
  const description =
    product.shortDescription ||
    `Shop ${product.title} at LIGHTINMOTION. Real-time ambient lighting & screen sync hardware engineered for gaming monitors, TVs, and desk setups across India.`;

  const firstImg = product.images?.find(
    (img) => img && !img.startsWith("data:")
  );
  const ogImage = absoluteImageUrl(firstImg);

  return {
    title,
    description,
    keywords: [
      product.title,
      product.category,
      ...CORE_SEO_KEYWORDS,
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      siteName: "LIGHTINMOTION",
      title,
      description,
      images: [
        {
          url: ogImage,
          alt: product.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export function buildProductJsonLd(
  product: DetailedProduct,
  reviews: ExtendedReviewItem[]
) {
  const slug = product.slug || product.id;
  const productUrl = `${SITE_URL}/products/${slug}`;
  const images = (product.images || [])
    .filter((img) => img && !img.startsWith("data:"))
    .map((img) => absoluteImageUrl(img));

  const validReviews = (reviews || []).filter(
    (r) => typeof r.rating === "number" && r.rating >= 1 && r.rating <= 5
  );
  const avgRating =
    validReviews.length > 0
      ? Number(
          (
            validReviews.reduce((sum, r) => sum + r.rating, 0) /
            validReviews.length
          ).toFixed(2)
        )
      : null;

  const productSchema: Record<string, unknown> = {
    "@type": "Product",
    name: product.title,
    description: product.shortDescription || product.introduction || product.headline,
    image: images.length > 0 ? images : [`${SITE_URL}/icon-512.png`],
    sku: product.variants?.[0]?.sku || `LIM-${product.id.toUpperCase()}`,
    brand: {
      "@type": "Brand",
      name: "LIGHTINMOTION",
    },
    category: product.category || "Ambient Lighting Hardware",
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      price: String(product.basePriceInINR || 1599),
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: "LIGHTINMOTION",
      },
    },
  };

  if (avgRating !== null && validReviews.length > 0) {
    productSchema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: String(avgRating),
      reviewCount: String(validReviews.length),
      bestRating: "5",
      worstRating: "1",
    };
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      productSchema,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Store",
            item: `${SITE_URL}/store`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: product.title,
            item: productUrl,
          },
        ],
      },
    ],
  };
}
