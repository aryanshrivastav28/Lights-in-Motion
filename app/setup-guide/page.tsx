import React from "react";
import type { Metadata } from "next";
import { getSetupGuidesData } from "@/lib/data/setup-guides-store";
import { getAllMergedProducts } from "@/lib/data/custom-catalog-store";
import { SetupGuideClient } from "@/components/setup/SetupGuideClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Setup Guide | LIGHTINMOTION",
  description:
    "Step-by-step installation, WLED 2.4 GHz Wi-Fi setup, LIGHTINMOTION App layout configuration, and video tutorials for every LIGHTINMOTION product.",
};

export default async function SetupGuidePage() {
  const [setupData, products] = await Promise.all([
    getSetupGuidesData(),
    getAllMergedProducts(),
  ]);

  return <SetupGuideClient initialData={setupData} products={products} />;
}
