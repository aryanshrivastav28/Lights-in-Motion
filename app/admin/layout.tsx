import React from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shopify Admin | LIGHTINMOTION",
  description: "Store Management, Customer Analytics & Order Processing",
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f1f1f1] text-[#202223] font-sans antialiased selection:bg-[#008060] selection:text-white">
      {children}
    </div>
  );
}
