import { useEffect } from "react";
import { TileLayer, useMap, ZoomControl } from "react-leaflet";
import { t } from "@/lib/i18n";
import "leaflet/dist/leaflet.css";

const custom = process.env.NEXT_PUBLIC_MAP_TILE_URL;
/**
 * OpenStreetMap by default, which needs no key. For heavy use, set
 * NEXT_PUBLIC_MAP_TILE_URL to a tile service of your own.
 */
export function MapTiles({ credit = "" }: { credit?: string }) {
  return (
    <>
      <TileLayer
        // Tile servers refuse requests that don't say which site they come from.
        referrerPolicy="strict-origin-when-cross-origin"
        attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors${credit}`}
        url={custom || "https://tile.openstreetmap.org/{z}/{x}/{y}.png"}
        maxZoom={19}
      />
      <ZoomControl zoomInTitle={t("Zoom in")} zoomOutTitle={t("Zoom out")} />
    </>
  );
}
export function FitMap({
  points,
  zoom = 16,
}: {
  points: [number, number][];
  zoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1)
      map.fitBounds(points, { padding: [35, 35], maxZoom: zoom });
    else if (points.length) map.setView(points[0], zoom);
  }, [map, points, zoom]);
  return null;
}
