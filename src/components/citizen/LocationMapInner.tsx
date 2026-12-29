"use client";

import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useI18n } from "@/i18n/provider";

interface LocationMapInnerProps {
  lat: number;
  lng: number;
  label: string;
}

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], 14, { animate: false });
  }, [map, lat, lng]);
  return null;
}

export default function LocationMapInner({ lat, lng, label }: LocationMapInnerProps) {
  const { t } = useI18n();
  const [tileIssue, setTileIssue] = useState<boolean>(false);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated">
      <div className="h-56 w-full sm:h-64">
        <MapContainer
          center={[lat, lng]}
          zoom={14}
          scrollWheelZoom={false}
          className="z-0 h-full w-full"
          attributionControl={true}
        >
          <RecenterMap lat={lat} lng={lng} />
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
            eventHandlers={{
              tileerror: () => setTileIssue(true),
            }}
          />
          <CircleMarker
            center={[lat, lng]}
            radius={10}
            pathOptions={{
              color: "#087a50",
              weight: 3,
              fillColor: "#16a36a",
              fillOpacity: 0.35,
            }}
          >
            <Popup>{label}</Popup>
          </CircleMarker>
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface px-3 py-2 text-[11px] text-fg-muted">
        <span>
          {t("submit.mapCoordsLabel")}{" "}
          <span className="font-mono text-fg-secondary">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </span>
        </span>
        <span>{tileIssue ? t("submit.mapOfflineNote") : t("submit.mapOnlineNote")}</span>
      </div>
    </div>
  );
}
