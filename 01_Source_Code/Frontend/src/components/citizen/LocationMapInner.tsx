"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useI18n } from "@/i18n/provider";
import {
  createMapLibreStyle,
  createOsmFallbackStyle,
  ensureMapLibreWorker,
  escapeHtml,
} from "@/lib/maplibreStyle";

interface LocationMapInnerProps {
  lat: number;
  lng: number;
  label: string;
}

function createPinElement(): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.style.width = "26px";
  wrap.style.height = "26px";
  wrap.style.borderRadius = "9999px";
  wrap.style.background = "rgba(14, 165, 233, 0.24)";
  wrap.style.border = "2px solid #0284c7";
  wrap.style.display = "flex";
  wrap.style.alignItems = "center";
  wrap.style.justifyContent = "center";
  wrap.style.boxShadow = "0 2px 10px rgba(2, 132, 199, 0.4)";
  wrap.style.cursor = "pointer";

  const core = document.createElement("div");
  core.style.width = "10px";
  core.style.height = "10px";
  core.style.borderRadius = "9999px";
  core.style.background = "#0284c7";
  core.style.border = "2px solid #ffffff";
  wrap.appendChild(core);
  return wrap;
}

export default function LocationMapInner({ lat, lng, label }: LocationMapInnerProps) {
  const { t } = useI18n();
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const themeRef = useRef<"light" | "dark">(resolvedTheme === "dark" ? "dark" : "light");
  const [tileIssue, setTileIssue] = useState<boolean>(false);

  // Initialize MapLibre GL JS instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialTheme: "light" | "dark" = resolvedTheme === "dark" ? "dark" : "light";
    themeRef.current = initialTheme;
    ensureMapLibreWorker();

    const map = new maplibregl.Map({
      container,
      style: createMapLibreStyle(initialTheme),
      center: [lng, lat],
      zoom: 14.2,
      scrollZoom: false,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    let fellBackToOsm = false;
    map.on("error", () => {
      if (!fellBackToOsm) {
        fellBackToOsm = true;
        map.setStyle(createOsmFallbackStyle());
      } else {
        setTileIssue(true);
      }
    });

    const popup = new maplibregl.Popup({ offset: 18, closeButton: false }).setHTML(
      `<div style="font-size:12px;font-weight:600;color:#0f172a;max-width:220px;line-height:1.4;">${escapeHtml(label)}</div>`,
    );

    const marker = new maplibregl.Marker({ element: createPinElement(), anchor: "center" })
      .setLngLat([lng, lat])
      .setPopup(popup)
      .addTo(map);

    mapRef.current = map;
    markerRef.current = marker;
    popupRef.current = popup;

    return () => {
      marker.remove();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      popupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update theme style smoothly when user switches Light <-> Dark
  useEffect(() => {
    const nextTheme: "light" | "dark" = resolvedTheme === "dark" ? "dark" : "light";
    if (!mapRef.current || themeRef.current === nextTheme) return;
    themeRef.current = nextTheme;
    setTileIssue(false);
    mapRef.current.setStyle(createMapLibreStyle(nextTheme));
  }, [resolvedTheme]);

  // Smoothly fly to updated coordinates & update popup label
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const popup = popupRef.current;
    if (!map || !marker) return;

    marker.setLngLat([lng, lat]);
    if (popup) {
      popup.setHTML(
        `<div style="font-size:12px;font-weight:600;color:#0f172a;max-width:220px;line-height:1.4;">${escapeHtml(label)}</div>`,
      );
    }
    map.easeTo({ center: [lng, lat], zoom: 14.2, duration: 450 });
  }, [lat, lng, label]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated">
      <div ref={containerRef} className="z-0 h-56 w-full sm:h-64" />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface px-3 py-2 text-[11px] text-fg-muted">
        <span>
          {t("submit.mapCoordsLabel")}{" "}
          <span className="font-mono text-fg-secondary">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </span>
        </span>
        <span>
          {tileIssue ? t("submit.mapOfflineNote") : `${t("submit.mapOnlineNote")} · MapLibre GL`}
        </span>
      </div>
    </div>
  );
}
