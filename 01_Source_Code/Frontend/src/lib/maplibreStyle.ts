import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";

let workerInitialized = false;

/**
 * Configures MapLibre GL JS v6 to load its self-contained ES module worker
 * from Next.js `public/maplibre-gl-worker.js`, preventing Turbopack chunk URL 404s.
 */
export function ensureMapLibreWorker(): void {
  if (workerInitialized || typeof window === "undefined") return;
  workerInitialized = true;
  maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.js`);
}

/**
 * Returns a 100% free, zero-API-key, HTTPS vector MapLibre GL JS style URL
 * powered by OpenFreeMap (OpenStreetMap data), adapting to NEXTCIV light/dark mode.
 */
export function createMapLibreStyle(theme: "light" | "dark"): string | StyleSpecification {
  return theme === "dark"
    ? "https://tiles.openfreemap.org/styles/dark"
    : "https://tiles.openfreemap.org/styles/liberty";
}

/**
 * Fallback keyless OpenStreetMap raster style if vector tiles fail to load.
 */
export function createOsmFallbackStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      "osm-raster": {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      },
    },
    layers: [
      {
        id: "osm-raster-layer",
        type: "raster",
        source: "osm-raster",
        minzoom: 0,
        maxzoom: 20,
      },
    ],
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
