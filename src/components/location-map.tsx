"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Polyline,
  useMap,
} from "react-leaflet";
import type { LatLngTuple } from "leaflet";
import "leaflet/dist/leaflet.css";

const COMPANY: LatLngTuple = [22.825249, 89.550433];

type RouteData = {
  distance: number;
  duration: number;
  geometry: {
    coordinates: [number, number][];
  };
};

function FitMap({ points }: { points: LatLngTuple[] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(points, {
        padding: [35, 35],
        maxZoom: 16,
      });
    } else if (points.length === 1) {
      map.setView(points[0], 16);
    }
  }, [map, points]);

  return null;
}

export default function LocationMap() {
  const [location, setLocation] =
    useState<LatLngTuple | null>(null);

  const [route, setRoute] =
    useState<LatLngTuple[]>([]);

  const [distance, setDistance] =
    useState<number | null>(null);

  const [duration, setDuration] =
    useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function findRoute() {
    if (loading) return;

    setError("");
    setRoute([]);
    setDistance(null);
    setDuration(null);
    setLocation(null);

    if (!navigator.geolocation) {
      setError("Location is not supported by your browser.");
      return;
    }

    setLoading(true);

    try {
      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            resolve,
            reject,
            {
              enableHighAccuracy: true,
              timeout: 15000,
              maximumAge: 0,
            }
          );
        }
      );

      const user: LatLngTuple = [
        position.coords.latitude,
        position.coords.longitude,
      ];

      setLocation(user);

      const coordinates =
        `${user[1]},${user[0]};${COMPANY[1]},${COMPANY[0]}`;

      const url =
        `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson`;

      const response = await fetch(url, {
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        throw new Error("Routing service unavailable.");
      }

      const data = await response.json() as {
        code: string;
        routes?: RouteData[];
      };

      const result = data.routes?.[0];

      if (data.code !== "Ok" || !result) {
        throw new Error("No driving route found.");
      }

      setDistance(result.distance / 1000);
      setDuration(result.duration / 60);

      setRoute(
        result.geometry.coordinates.map(
          ([lng, lat]): LatLngTuple => [lat, lng]
        )
      );
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        err.code === 1
      ) {
        setError(
          "Location permission denied. Enable location access."
        );
      } else {
        setError(
          "Unable to get location or route. Try again or open Google Maps."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  const points: LatLngTuple[] =
    route.length > 0
      ? route
      : location
        ? [COMPANY, location]
        : [COMPANY];

  const directionsUrl =
    `https://www.google.com/maps/dir/?api=1&destination=${COMPANY.join(",")}&travelmode=driving` +
    (location ? `&origin=${location.join(",")}` : "");

  return (
  <section className="grid items-start gap-10 py-8 lg:grid-cols-[1fr_360px]">

    <div>
      <p className="text-xs font-semibold tracking-[0.18em] text-[#79dbc9]">
        VISIT OUR LOCATION
      </p>

      <h2 className="mt-3 text-3xl font-semibold text-white">
        Find StockFlow
      </h2>

      <p className="mt-3 max-w-lg text-sm leading-7 text-[#a9bcda]">
        Warehouse and supply chain management made simple.
        Find our designated warehouse location in Khulna, Bangladesh.
      </p>

      <div className="mt-6 space-y-5">

        <div className="flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              Warehouse Address
            </p>
            <p className="mt-1 text-sm text-[#a9bcda]">
              Khulna New Market, New Market Road,
              Khulna, Bangladesh
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              Customer Support
            </p>
            <p className="mt-1 text-sm text-[#a9bcda]">
              Account access and warehouse assistance
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 21V8l9-5 9 5v13H3Z" />
              <path d="M8 21V12h8v9" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              StockFlow Operations
            </p>
            <p className="mt-1 text-sm text-[#a9bcda]">
              Inventory, procurement, logistics and distribution
            </p>
          </div>
        </div>

      </div>
    </div>

    <div className="w-full lg:justify-self-end">

      <div className="relative isolate overflow-hidden rounded-xl border border-white/10">
        <MapContainer
          center={COMPANY}
          zoom={16}
          scrollWheelZoom={false}
          style={{
            height: "220px",
            width: "100%",
            color: "#111827",
          }}
        >
          <TileLayer
            referrerPolicy="strict-origin-when-cross-origin"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a> | Routing: <a href="https://project-osrm.org/">OSRM</a>'
            url={`https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY ?? ""}`}
            maxZoom={19}
          />

          <CircleMarker
            center={COMPANY}
            radius={10}
            pathOptions={{
              color: "#ffffff",
              fillColor: "#ef4444",
              fillOpacity: 1,
              weight: 3,
            }}
          >
            <Popup>
              StockFlow destination - Khulna New Market
            </Popup>
          </CircleMarker>

          {location && (
            <CircleMarker
              center={location}
              radius={9}
              pathOptions={{
                color: "#ffffff",
                fillColor: "#2563eb",
                fillOpacity: 1,
                weight: 3,
              }}
            >
              <Popup>Your current location</Popup>
            </CircleMarker>
          )}

          {route.length > 0 && (
            <Polyline
              positions={route}
              pathOptions={{
                color: "#2563eb",
                weight: 5,
                opacity: 0.9,
              }}
            />
          )}

          <FitMap points={points} />
        </MapContainer>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">

        <button
          type="button"
          onClick={findRoute}
          disabled={loading}
          className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/15 px-2 py-2.5 text-xs font-medium text-white transition hover:border-blue-400 hover:bg-white/5 disabled:opacity-50"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m22 2-7 20-4-9-9-4 20-7Z" />
          </svg>
          {loading ? "Locating..." : "My Direction"}
        </button>

        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/15 px-2 py-2.5 text-xs font-medium text-white transition hover:border-blue-400 hover:bg-white/5"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#79dbc9" strokeWidth="2">
            <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          Google Maps
        </a>

      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs text-red-400">
          {error}
        </p>
      )}

      {distance !== null && duration !== null && !error && (
        <p role="status" className="sr-only">
          Route calculated successfully.
          Distance: {distance} meters.
          Estimated duration: {duration} seconds.
        </p>
      )}

      <p className="mt-3 text-[10px] leading-relaxed text-[#a9bcda]">
        Location is requested only when you click My Direction.
        Coordinates are sent to the OSRM routing service.
      </p>

    </div>
  </section>
);
}