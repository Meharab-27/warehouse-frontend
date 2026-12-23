import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import { Suspense } from "react";
import Workspace from "@/components/workspace";
import Providers from "@/providers";

export const metadata: Metadata = {
  title: "StockFlow | Warehouse management",
  description: "Warehouse and supply chain management",
  referrer: "no-referrer",
  icons: { icon: "/stockflow.svg" },
};
export const viewport: Viewport = {
  themeColor: "#102344",
  viewportFit: "cover",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Suspense fallback={<div className="splash">Loading StockFlow…</div>}>
            <Workspace />
            {children}
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
