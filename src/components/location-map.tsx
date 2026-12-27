"use client";

import { Headset, MapPin, Navigation } from "lucide-react";
import { useMemo, useState } from "react";
import { CircleMarker, MapContainer, Polyline, Popup } from "react-leaflet";
import { count, t } from "@/lib/i18n";
import { FitMap, MapTiles } from "./map-tiles";
import { Button, buttonVariants } from "./ui/button";

type Point = [number, number];
const office: Point = [22.825249, 89.550433];
const routing = "https://router.project-osrm.org/route/v1/driving/";

const locate = () =>
  new Promise<Point>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve([coords.latitude, coords.longitude]),
      reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
type Route = { from: Point; path: Point[]; km: number; minutes: number };
async function findRoute(): Promise<Route> {
  if (!navigator.geolocation)
    throw new Error("This browser can’t share your location.");
  const from = await locate().catch((e: GeolocationPositionError) => {
    throw new Error(
      e.code === e.PERMISSION_DENIED
        ? t(
            "Location access is off. Allow it in your browser, or open Google Maps.",
          )
        : t("Your location couldn’t be found. Try again, or open Google Maps."),
    );
  });
  const points = [from, office].map(([lat, lng]) => `${lng},${lat}`).join(";");
  const failed = new Error(
    "No driving route was found. Try again, or open Google Maps.",
  );
  const response = await fetch(
    `${routing}${points}?overview=full&geometries=geojson`,
    { signal: AbortSignal.timeout(15000) },
  ).catch(() => {
    throw failed;
  });
  if (!response.ok) throw failed;
  const data: {
    code: string;
    routes?: {
      distance: number;
      duration: number;
      geometry: { coordinates: Point[] };
    }[];
  } = await response.json();
  const route = data.routes?.[0];
  if (data.code !== "Ok" || !route) throw failed;
  return {
    from,
    path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    km: route.distance / 1000,
    minutes: Math.max(1, Math.round(route.duration / 60)),
  };
}
const dot = (fillColor: string) => ({
  color: "#ffffff",
  fillColor,
  fillOpacity: 1,
  weight: 3,
});

export default function LocationMap() {
  const [route, setRoute] = useState<Route>(),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const points = useMemo(() => route?.path ?? [office], [route]);
  async function show() {
    setLoading(true);
    setError("");
    setRoute(undefined);
    try {
      setRoute(await findRoute());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${office.join(",")}&travelmode=driving${
    route ? `&origin=${route.from.join(",")}` : ""
  }`;
  return (
    <section className="grid items-center gap-8 py-12 md:grid-cols-[1fr_1.3fr] md:gap-14">
      <div>
        <h2 className="text-[clamp(26px,2.8vw,36px)] leading-tight tracking-[-0.03em]">
          {t("Find us in Khulna")}
        </h2>
        <ul className="mt-6 grid gap-5 text-[15px] text-[#a9bcda]">
          <li className="flex gap-3">
            <MapPin className="mt-0.5 text-mint" />
            {t("Khulna New Market, New Market Road, Khulna, Bangladesh")}
          </li>
          <li className="flex gap-3">
            <Headset className="mt-0.5 text-mint" />
            {t("Help with accounts and warehouse questions")}
          </li>
        </ul>
        <div className="mt-7 flex flex-wrap gap-2.5">
          <Button
            variant="glass"
            type="button"
            disabled={loading}
            onClick={show}
          >
            <Navigation />
            {loading ? t("Finding your route…") : t("Show my route")}
          </Button>
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "glass" })}
          >
            <MapPin />
            {t("Open in Google Maps")}
          </a>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-[15px] text-[#ffb3a8]">
            {t(error)}
          </p>
        )}
        <output className="mt-4 block text-[15px] text-white">
          {route &&
            count(
              route.minutes,
              "{km} km, about 1 minute by car",
              "{km} km, about {n} minutes by car",
              { km: route.km.toFixed(1) },
            )}
        </output>
        <p className="mt-2 max-w-[46ch] text-[13px] text-[#a9bcda]">
          {t(
            "Your location is only read when you ask for a route. It goes to the OSRM routing service to work out the way.",
          )}
        </p>
      </div>
      <div className="isolate overflow-hidden rounded-2xl border border-white/10">
        <MapContainer
          center={office}
          zoom={16}
          scrollWheelZoom={false}
          zoomControl={false}
          className="h-[300px] w-full text-foreground md:h-[360px]"
        >
          <MapTiles credit=' | Routing by <a href="https://project-osrm.org/">OSRM</a>' />
          <CircleMarker
            center={office}
            radius={10}
            pathOptions={dot("#0c8778")}
          >
            <Popup>{t("StockFlow, Khulna New Market")}</Popup>
          </CircleMarker>
          {route && (
            <>
              <CircleMarker
                center={route.from}
                radius={9}
                pathOptions={dot("#225dde")}
              >
                <Popup>{t("Your location")}</Popup>
              </CircleMarker>
              <Polyline
                positions={route.path}
                pathOptions={{ color: "#225dde", weight: 5, opacity: 0.9 }}
              />
            </>
          )}
          <FitMap points={points} />
        </MapContainer>
      </div>
    </section>
  );
}
