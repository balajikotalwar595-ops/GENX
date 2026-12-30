import type { ComplaintPriority } from "@/types/dashboard";
import type { OfficerGrievanceItem } from "@/types/officer";

export interface HotspotCluster {
  id: string;
  lat: number; // Approximate area-level latitude (rounded to 3 decimals)
  lng: number; // Approximate area-level longitude (rounded to 3 decimals)
  items: OfficerGrievanceItem[];
  highestSeverity: ComplaintPriority;
  wards: string[];
}

export const SEVERITY_COLORS: Record<
  ComplaintPriority,
  { stroke: string; fill: string; bgHex: string; labelKey: string }
> = {
  Low: {
    stroke: "#087a50",
    fill: "#16a36a",
    bgHex: "#087a50",
    labelKey: "officerOps.legendLow",
  },
  Medium: {
    stroke: "#175c8c",
    fill: "#2685c7",
    bgHex: "#2685c7",
    labelKey: "officerOps.legendMedium",
  },
  High: {
    stroke: "#b45309",
    fill: "#f59e0b",
    bgHex: "#d97706",
    labelKey: "officerOps.legendHigh",
  },
  Critical: {
    stroke: "#991b1b",
    fill: "#dc2626",
    bgHex: "#dc2626",
    labelKey: "officerOps.legendCritical",
  },
};

const SEVERITY_RANK: Record<ComplaintPriority, number> = {
  Low: 0,
  Medium: 1,
  High: 2,
  Critical: 3,
};

/** Round coordinates to 3 decimals (~110m area precision) so exact locations are never exposed. */
export function approximateCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function clusterRadiusForZoom(zoom: number): number {
  if (zoom >= 16) return 80;
  if (zoom >= 15) return 180;
  if (zoom >= 14) return 380;
  if (zoom >= 13) return 750;
  return 1600;
}

/** Deterministic greedy proximity clustering using approximate area coordinates. */
export function buildHotspotClusters(
  items: OfficerGrievanceItem[],
  radiusMeters: number,
): HotspotCluster[] {
  const clusters: HotspotCluster[] = [];

  for (const item of items) {
    const lat = approximateCoord(item.coordinates.lat);
    const lng = approximateCoord(item.coordinates.lng);

    const existing = clusters.find(
      (c) => haversineMeters(c.lat, c.lng, lat, lng) <= radiusMeters,
    );

    if (existing) {
      const n = existing.items.length;
      existing.lat = (existing.lat * n + lat) / (n + 1);
      existing.lng = (existing.lng * n + lng) / (n + 1);
      existing.items.push(item);
      if (SEVERITY_RANK[item.priority] > SEVERITY_RANK[existing.highestSeverity]) {
        existing.highestSeverity = item.priority;
      }
      if (!existing.wards.includes(item.ward)) {
        existing.wards.push(item.ward);
      }
    } else {
      clusters.push({
        id: `cluster-${item.id}`,
        lat,
        lng,
        items: [item],
        highestSeverity: item.priority,
        wards: [item.ward],
      });
    }
  }

  return clusters;
}
