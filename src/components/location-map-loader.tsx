"use client";

import dynamic from "next/dynamic";

const LocationMap = dynamic(
  () => import("./location-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[380px] items-center justify-center rounded-2xl border border-white/10 text-[#a9bcda]">
        Loading map...
      </div>
    ),
  }
);

export default LocationMap;
