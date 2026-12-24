import type { Metadata, Viewport } from "next";
import "@fontsource-variable/google-sans-flex/index.css";
import "./globals.css";
import { Suspense } from "react";
import Workspace from "@/components/workspace";
import Providers from "@/providers";

export const metadata: Metadata = {
  title: "StockFlow | Warehouse management",
  description:
    "See every carton from the dock to the customer. StockFlow runs receiving, inventory, purchasing and delivery for growing warehouses.",
  referrer: "no-referrer",
  icons: { icon: "/stockflow.svg" },
};
export const viewport: Viewport = {
  themeColor: "#0d2041",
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
