import React from "react";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Control Portal | LIGHTINMOTION",
  description: "Store Management, Customer Analytics & Order Processing",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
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
