import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StockFlow",
    short_name: "StockFlow",
    description: "Warehouse, purchasing and delivery work in one place.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0d2041",
    theme_color: "#0d2041",
    icons: [{ src: "/stockflow.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
