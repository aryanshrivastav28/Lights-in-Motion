import React from "react";
import { StorefrontCatalog } from "@/components/store/StorefrontCatalog";
import { getAllMergedProducts } from "@/lib/data/custom-catalog-store";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Hardware Store | LIGHTINMOTION",
  description:
    "Explore cinema-grade ambient lighting hardware, zero-latency sync boxes, cloud lights, and custom display backlights.",
};

export default async function StorePage() {
  const initialProducts = await getAllMergedProducts();
  return <StorefrontCatalog initialProducts={initialProducts} />;
}
