"use client";

import dynamic from "next/dynamic";
import { t } from "@/lib/i18n";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[380px] place-items-center text-[#a9bcda]">
      {t("Loading map…")}
    </div>
  ),
});

export default LocationMap;
