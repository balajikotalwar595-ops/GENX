"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  buildHotspotClusters,
  clusterRadiusForZoom,
  SEVERITY_COLORS,
  type HotspotCluster,
} from "./hotspotClustering";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem } from "@/types/officer";

interface HotspotMapInnerProps {
  grievances: OfficerGrievanceItem[];
  compact?: boolean;
}

function ZoomWatcher({ onZoom }: { onZoom: (zoom: number) => void }) {
  useMapEvents({
    zoomend: (event) => {
      onZoom(event.target.getZoom());
    },
  });
  return null;
}

function ZoomButton({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => map.setView([lat, lng], Math.min(zoom + 2, 16), { animate: true })}
      className="mt-2 inline-flex w-full items-center justify-center rounded-md bg-[#087a50] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#066341]"
    >
      {t("officerOps.clusterZoomBtn")}
    </button>
  );
}

function createClusterIcon(count: number, bgHex: string): L.DivIcon {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(bgHex) ? bgHex : "#2685c7";
  const size = safeCount >= 5 ? 42 : 36;
  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;background:${safeHex};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.3);border-radius:9999px;color:#ffffff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;">${safeCount}</div>`,
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function ClusterPopupContent({ cluster, zoom }: { cluster: HotspotCluster; zoom: number }) {
  const { t, tCategory, tPriority } = useI18n();
  return (
    <div className="min-w-[200px] max-w-[250px] space-y-2 text-xs text-slate-800">
      <p className="font-semibold text-slate-900">
        {t("officerOps.clusterPopupTitle", { count: cluster.items.length })}
      </p>
      <p className="text-[11px] text-slate-600">{cluster.wards.join(" · ")}</p>
      <ul className="max-h-36 space-y-1.5 overflow-y-auto border-t border-slate-200 pt-2">
        {cluster.items.map((item) => (
          <li key={item.id} className="leading-snug">
            <Link
              href={`/officer/grievances/${item.id}`}
              className="font-mono font-semibold text-[#175c8c] hover:underline"
            >
              {item.id}
            </Link>{" "}
            <span className="text-[10px] font-medium text-slate-500">
              ({tPriority(item.priority)} · {tCategory(item.category)})
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[10px] text-slate-500">{t("officerOps.areaPointNote")}</p>
      <ZoomButton lat={cluster.lat} lng={cluster.lng} zoom={zoom} />
    </div>
  );
}

export default function HotspotMapInner({ grievances, compact = false }: HotspotMapInnerProps) {
  const { t, tCategory, tPriority } = useI18n();
  const [zoom, setZoom] = useState<number>(13);
  const [tileOffline, setTileOffline] = useState<boolean>(false);

  const center = useMemo<[number, number]>(() => {
    if (grievances.length === 0) return [19.076, 72.8777];
    const lat = grievances.reduce((sum, g) => sum + g.coordinates.lat, 0) / grievances.length;
    const lng = grievances.reduce((sum, g) => sum + g.coordinates.lng, 0) / grievances.length;
    return [lat, lng];
  }, [grievances]);

  const clusters = useMemo(
    () => buildHotspotClusters(grievances, clusterRadiusForZoom(zoom)),
    [grievances, zoom],
  );

  return (
    <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated">
      <div className={compact ? "h-64 w-full sm:h-72" : "h-72 w-full sm:h-96 lg:h-[460px]"}>
        <MapContainer
          center={center}
          zoom={zoom}
          scrollWheelZoom={!compact}
          className="z-0 h-full w-full"
          attributionControl={true}
        >
          <ZoomWatcher onZoom={setZoom} />
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
            eventHandlers={{
              tileerror: () => setTileOffline(true),
            }}
          />

          {clusters.map((cluster) => {
            if (cluster.items.length > 1) {
              const color = SEVERITY_COLORS[cluster.highestSeverity];
              return (
                <Marker
                  key={cluster.id}
                  position={[cluster.lat, cluster.lng]}
                  icon={createClusterIcon(cluster.items.length, color.bgHex)}
                >
                  <Popup>
                    <ClusterPopupContent cluster={cluster} zoom={zoom} />
                  </Popup>
                </Marker>
              );
            }

            const item = cluster.items[0];
            const color = SEVERITY_COLORS[item.priority];
            return (
              <CircleMarker
                key={item.id}
                center={[cluster.lat, cluster.lng]}
                radius={10}
                pathOptions={{
                  color: color.stroke,
                  weight: 2.5,
                  fillColor: color.fill,
                  fillOpacity: 0.78,
                }}
              >
                <Popup>
                  <div className="min-w-[190px] space-y-1.5 text-xs text-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#175c8c]">{item.id}</span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: color.bgHex }}
                      >
                        {tPriority(item.priority)}
                      </span>
                    </div>
                    <p className="font-medium leading-snug text-slate-900">{item.title}</p>
                    <p className="text-[11px] text-slate-600">
                      {tCategory(item.category)} · {item.ward}
                    </p>
                    <p className="text-[10px] text-slate-500">{t("officerOps.areaPointNote")}</p>
                    <Link
                      href={`/officer/grievances/${item.id}`}
                      className="inline-block pt-1 font-semibold text-[#087a50] hover:underline"
                    >
                      {t("common.openCase")} →
                    </Link>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface px-3.5 py-2 text-[11px] text-fg-muted">
        <span>{tileOffline ? t("officerOps.mapOfflineNotice") : t("officerOps.mapOnlineNotice")}</span>
        <span>{t("officerOps.areaPointNote")}</span>
      </div>
    </div>
  );
}
