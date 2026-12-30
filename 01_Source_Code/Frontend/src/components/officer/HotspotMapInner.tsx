"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  buildHotspotClusters,
  clusterRadiusForZoom,
  SEVERITY_COLORS,
  type HotspotCluster,
} from "./hotspotClustering";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useI18n } from "@/i18n/provider";
import {
  createMapLibreStyle,
  createOsmFallbackStyle,
  ensureMapLibreWorker,
  escapeHtml,
} from "@/lib/maplibreStyle";
import type { OfficerGrievanceItem } from "@/types/officer";

interface HotspotMapInnerProps {
  grievances: OfficerGrievanceItem[];
  compact?: boolean;
}

function createClusterPinElement(count: number, bgHex: string): HTMLDivElement {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(bgHex) ? bgHex : "#2685c7";
  const size = safeCount >= 5 ? 42 : 36;
  const el = document.createElement("div");
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.background = safeHex;
  el.style.border = "3px solid #ffffff";
  el.style.boxShadow = "0 3px 10px rgba(0,0,0,0.32)";
  el.style.borderRadius = "9999px";
  el.style.color = "#ffffff";
  el.style.fontWeight = "700";
  el.style.fontSize = "13px";
  el.style.display = "flex";
  el.style.alignItems = "center";
  el.style.justifyContent = "center";
  el.style.cursor = "pointer";
  el.textContent = String(safeCount);
  return el;
}

function createSinglePinElement(fill: string, stroke: string): HTMLDivElement {
  const el = document.createElement("div");
  el.style.width = "20px";
  el.style.height = "20px";
  el.style.borderRadius = "9999px";
  el.style.background = fill;
  el.style.border = `2.5px solid ${stroke}`;
  el.style.boxShadow = "0 2px 8px rgba(0,0,0,0.28)";
  el.style.opacity = "0.9";
  el.style.cursor = "pointer";
  return el;
}

export default function HotspotMapInner({ grievances, compact = false }: HotspotMapInnerProps) {
  const router = useRouter();
  const { t, tCategory, tPriority } = useI18n();
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const themeRef = useRef<"light" | "dark">(resolvedTheme === "dark" ? "dark" : "light");

  const [zoom, setZoom] = useState<number>(13);
  const [tileOffline, setTileOffline] = useState<boolean>(false);

  const center = useMemo<[number, number]>(() => {
    if (grievances.length === 0) return [72.8777, 19.076]; // [lng, lat]
    const lat = grievances.reduce((sum, g) => sum + g.coordinates.lat, 0) / grievances.length;
    const lng = grievances.reduce((sum, g) => sum + g.coordinates.lng, 0) / grievances.length;
    return [lng, lat];
  }, [grievances]);

  const clusters = useMemo(
    () => buildHotspotClusters(grievances, clusterRadiusForZoom(zoom)),
    [grievances, zoom],
  );

  // Initialize MapLibre GL JS map once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialTheme: "light" | "dark" = resolvedTheme === "dark" ? "dark" : "light";
    themeRef.current = initialTheme;
    ensureMapLibreWorker();

    const map = new maplibregl.Map({
      container,
      style: createMapLibreStyle(initialTheme),
      center,
      zoom: 13,
      scrollZoom: !compact,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: !compact }), "top-right");
    if (!compact) {
      map.addControl(new maplibregl.FullscreenControl(), "top-right");
    }

    map.on("zoomend", () => {
      setZoom(Math.round(map.getZoom()));
    });

    let fellBackToOsm = false;
    map.on("error", () => {
      if (!fellBackToOsm) {
        fellBackToOsm = true;
        map.setStyle(createOsmFallbackStyle());
      } else {
        setTileOffline(true);
      }
    });

    mapRef.current = map;

    return () => {
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  // Sync light/dark style dynamically
  useEffect(() => {
    const nextTheme: "light" | "dark" = resolvedTheme === "dark" ? "dark" : "light";
    if (!mapRef.current || themeRef.current === nextTheme) return;
    themeRef.current = nextTheme;
    setTileOffline(false);
    mapRef.current.setStyle(createMapLibreStyle(nextTheme));
  }, [resolvedTheme]);

  // Re-fit bounds when filtered grievances list changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || grievances.length === 0) return;

    if (grievances.length === 1) {
      const only = grievances[0];
      map.easeTo({
        center: [only.coordinates.lng, only.coordinates.lat],
        zoom: 14,
        duration: 450,
      });
      return;
    }

    const bounds = new maplibregl.LngLatBounds();
    for (const g of grievances) {
      bounds.extend([g.coordinates.lng, g.coordinates.lat]);
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 450 });
    }
  }, [grievances]);

  // Render cluster and single-complaint MapLibre markers & popups
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    const buildClusterPopupNode = (cluster: HotspotCluster): HTMLDivElement => {
      const root = document.createElement("div");
      root.className = "min-w-[205px] max-w-[260px] space-y-2 text-xs text-slate-800";

      const title = document.createElement("p");
      title.className = "font-semibold text-slate-900";
      title.textContent = t("officerOps.clusterPopupTitle", { count: cluster.items.length });
      root.appendChild(title);

      const wards = document.createElement("p");
      wards.className = "text-[11px] text-slate-600";
      wards.textContent = cluster.wards.join(" · ");
      root.appendChild(wards);

      const list = document.createElement("ul");
      list.className = "max-h-36 space-y-1.5 overflow-y-auto border-t border-slate-200 pt-2";
      for (const item of cluster.items) {
        const li = document.createElement("li");
        li.className = "leading-snug";

        const link = document.createElement("a");
        link.href = `/officer/grievances/${encodeURIComponent(item.id)}`;
        link.className = "font-mono font-semibold text-[#175c8c] hover:underline";
        link.textContent = item.id;
        link.addEventListener("click", (e) => {
          e.preventDefault();
          router.push(`/officer/grievances/${encodeURIComponent(item.id)}`);
        });

        const meta = document.createElement("span");
        meta.className = "ml-1 text-[10px] font-medium text-slate-500";
        meta.textContent = `(${tPriority(item.priority)} · ${tCategory(item.category)})`;

        li.appendChild(link);
        li.appendChild(meta);
        list.appendChild(li);
      }
      root.appendChild(list);

      const note = document.createElement("p");
      note.className = "text-[10px] text-slate-500";
      note.textContent = t("officerOps.areaPointNote");
      root.appendChild(note);

      const zoomBtn = document.createElement("button");
      zoomBtn.type = "button";
      zoomBtn.className =
        "mt-1 inline-flex w-full items-center justify-center rounded-md bg-[#0284c7] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0369a1]";
      zoomBtn.textContent = t("officerOps.clusterZoomBtn");
      zoomBtn.addEventListener("click", () => {
        map.flyTo({
          center: [cluster.lng, cluster.lat],
          zoom: Math.min(map.getZoom() + 2, 16),
          duration: 500,
        });
      });
      root.appendChild(zoomBtn);

      return root;
    };

    const buildSinglePopupNode = (item: OfficerGrievanceItem, bgHex: string): HTMLDivElement => {
      const root = document.createElement("div");
      root.className = "min-w-[195px] max-w-[250px] space-y-1.5 text-xs text-slate-800";

      const header = document.createElement("div");
      header.className = "flex items-center justify-between gap-2";
      header.innerHTML = `<span class="font-mono font-semibold text-[#175c8c]">${escapeHtml(item.id)}</span><span class="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white" style="background-color:${escapeHtml(bgHex)}">${escapeHtml(tPriority(item.priority))}</span>`;
      root.appendChild(header);

      const title = document.createElement("p");
      title.className = "font-medium leading-snug text-slate-900";
      title.textContent = item.title;
      root.appendChild(title);

      const sub = document.createElement("p");
      sub.className = "text-[11px] text-slate-600";
      sub.textContent = `${tCategory(item.category)} · ${item.ward}`;
      root.appendChild(sub);

      const note = document.createElement("p");
      note.className = "text-[10px] text-slate-500";
      note.textContent = t("officerOps.areaPointNote");
      root.appendChild(note);

      const link = document.createElement("a");
      link.href = `/officer/grievances/${encodeURIComponent(item.id)}`;
      link.className = "inline-block pt-1 font-semibold text-[#0284c7] hover:underline";
      link.textContent = `${t("common.openCase")} →`;
      link.addEventListener("click", (e) => {
        e.preventDefault();
        router.push(`/officer/grievances/${encodeURIComponent(item.id)}`);
      });
      root.appendChild(link);

      return root;
    };

    const nextMarkers: maplibregl.Marker[] = [];

    for (const cluster of clusters) {
      if (cluster.items.length > 1) {
        const color = SEVERITY_COLORS[cluster.highestSeverity];
        const popup = new maplibregl.Popup({ offset: 22, maxWidth: "280px" }).setDOMContent(
          buildClusterPopupNode(cluster),
        );
        const marker = new maplibregl.Marker({
          element: createClusterPinElement(cluster.items.length, color.bgHex),
          anchor: "center",
        })
          .setLngLat([cluster.lng, cluster.lat])
          .setPopup(popup)
          .addTo(map);
        nextMarkers.push(marker);
      } else {
        const item = cluster.items[0];
        const color = SEVERITY_COLORS[item.priority];
        const popup = new maplibregl.Popup({ offset: 14, maxWidth: "270px" }).setDOMContent(
          buildSinglePopupNode(item, color.bgHex),
        );
        const marker = new maplibregl.Marker({
          element: createSinglePinElement(color.fill, color.stroke),
          anchor: "center",
        })
          .setLngLat([cluster.lng, cluster.lat])
          .setPopup(popup)
          .addTo(map);
        nextMarkers.push(marker);
      }
    }

    markersRef.current = nextMarkers;
  }, [clusters, router, t, tCategory, tPriority]);

  return (
    <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated">
      <div
        ref={containerRef}
        className={compact ? "z-0 h-64 w-full sm:h-72" : "z-0 h-72 w-full sm:h-96 lg:h-[460px]"}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface px-3.5 py-2 text-[11px] text-fg-muted">
        <span>
          {tileOffline
            ? t("officerOps.mapOfflineNotice")
            : `${t("officerOps.mapOnlineNotice")} · MapLibre GL JS`}
        </span>
        <span>{t("officerOps.areaPointNote")}</span>
      </div>
    </div>
  );
}
