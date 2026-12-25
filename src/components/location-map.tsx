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
    <section className="grid gap-8 py-10 md:grid-cols-2">
      <div className="flex flex-col justify-center">
        <p className="mb-3 text-sm font-medium text-mint">
          VISIT OUR LOCATION
        </p>

        <h2 className="text-3xl font-semibold text-white">
          Find StockFlow
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-[#a9bcda]">
          Khulna New Market, New Market Road,
          Khulna, Bangladesh
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-[#a9bcda]">
              Road distance
            </p>
            <p className="mt-2 text-xl font-semibold text-white">
              {distance === null
                ? "--"
                : `${distance.toFixed(2)} km`}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-[#a9bcda]">
              Estimated drive
            </p>
            <p className="mt-2 text-xl font-semibold text-white">
              {duration === null
                ? "--"
                : `${Math.ceil(duration)} min`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={findRoute}
          disabled={loading}
          className="mt-5 rounded-xl bg-blue-600 px-5 py-3 font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          {loading
            ? "Finding your route..."
            : location
              ? "Refresh My Location"
              : "Use My Current Location"}
        </button>

        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 rounded-xl border border-white/20 px-5 py-3 text-center text-sm text-white hover:bg-white/10"
        >
          Open Directions in Google Maps
        </a>

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        )}

        <p className="mt-4 text-xs text-[#a9bcda]">
          Location is requested only when you click the button.
          Coordinates are sent to the OSRM routing service.
          Estimated travel time does not include live traffic.
        </p>
      </div>

      <div className="relative isolate overflow-hidden rounded-2xl border border-white/10">
        <MapContainer
          center={COMPANY}
          zoom={16}
          scrollWheelZoom={false}
          style={{
            height: "380px",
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
    </section>
  );
}
