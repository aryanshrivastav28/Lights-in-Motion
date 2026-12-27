import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function AdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div data-lim-admin-shell="true">
      <style
        dangerouslySetInnerHTML={{
          __html: ".lim-public-chrome{display:none!important;}",
        }}
      />
      {children}
    </div>
  );
}
