"use client";

import dynamic from "next/dynamic";
import { useI18n } from "@/i18n/provider";

const LocationMapInner = dynamic(() => import("./LocationMapInner"), {
  ssr: false,
});

interface LocationPreviewMapProps {
  lat: number;
  lng: number;
  label: string;
}

export default function LocationPreviewMap({ lat, lng, label }: LocationPreviewMapProps) {
  const { t } = useI18n();
  return (
    <div aria-label={t("submit.mapPreviewLabel")}>
      <LocationMapInner lat={lat} lng={lng} label={label} />
    </div>
  );
}
