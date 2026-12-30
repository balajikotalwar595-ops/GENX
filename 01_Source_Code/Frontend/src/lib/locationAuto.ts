import type { GeoCoordinates } from "@/components/ui/CurrentLocationInput";

export const WARD_COORDINATES: Record<string, { lat: number; lng: number }> = {
  "Ward 3 – Civil Lines": { lat: 19.086, lng: 72.874 },
  "Ward 5 – Shivaji Nagar": { lat: 19.0795, lng: 72.868 },
  "Ward 7 – Lakeview": { lat: 19.0825, lng: 72.885 },
  "Ward 9 – Station Road": { lat: 19.065, lng: 72.881 },
  "Ward 12 – Sector 12": { lat: 19.076, lng: 72.8777 },
  "Ward 14 – MG Road": { lat: 19.069, lng: 72.871 },
};

export type AutoLocationErrorReason =
  | "unsupported"
  | "insecure"
  | "denied"
  | "unavailable"
  | "timeout"
  | "unknown";

export type AutoLocationResult =
  | {
      ok: true;
      coordinates: GeoCoordinates;
      address: string;
      landmark: string | null;
      area: string | null;
      nearestWard: string | null;
      addressResolved: boolean;
    }
  | {
      ok: false;
      reason: AutoLocationErrorReason;
    };

export function isGeolocationSecureContext(): boolean {
  if (typeof window === "undefined") return false;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export async function queryGeolocationPermission(): Promise<
  "granted" | "prompt" | "denied" | "unknown"
> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unknown";
  }
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "unknown";
  }
}

/** Haversine distance in kilometers. */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Returns the nearest municipal ward if coordinates are within 25 km of the city center,
 * otherwise returns null so out-of-city testers keep their selected ward cleanly.
 */
export function findNearestWard(lat: number, lng: number): string | null {
  let closestWard: string | null = null;
  let minKm = Infinity;
  for (const [ward, coords] of Object.entries(WARD_COORDINATES)) {
    const dist = haversineKm(lat, lng, coords.lat, coords.lng);
    if (dist < minKm) {
      minKm = dist;
      closestWard = ward;
    }
  }
  return minKm <= 25 ? closestWard : null;
}

function getPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function mapGeoError(err: unknown): AutoLocationErrorReason {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = Number((err as { code: unknown }).code);
    if (code === 1) return "denied";
    if (code === 2) return "unavailable";
    if (code === 3) return "timeout";
  }
  return "unknown";
}

/**
 * Advanced two-stage GPS acquisition + server-side reverse geocoding + nearest ward detection.
 * Stage 1: High-accuracy GPS (fast timeout).
 * Stage 2: Automatic fallback to network/coarse GPS if high-accuracy times out on desktop/indoor Wi-Fi.
 * Stage 3: Reverse-geocodes (lat, lng) into a readable street address & nearby landmark via `/api/location/reverse`.
 */
export async function detectCurrentLocationAdvanced(): Promise<AutoLocationResult> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return { ok: false, reason: "unsupported" };
  }
  if (!isGeolocationSecureContext()) {
    return { ok: false, reason: "insecure" };
  }

  let position: GeolocationPosition;
  try {
    position = await getPositionOnce({
      enableHighAccuracy: true,
      timeout: 7000,
      maximumAge: 60_000,
    });
  } catch (highAccErr) {
    const reason = mapGeoError(highAccErr);
    if (reason === "denied") {
      return { ok: false, reason: "denied" };
    }
    // Automatic fallback to coarse/Wi-Fi geolocation for indoor/desktop reliability
    try {
      position = await getPositionOnce({
        enableHighAccuracy: false,
        timeout: 7000,
        maximumAge: 180_000,
      });
    } catch (fallbackErr) {
      return { ok: false, reason: mapGeoError(fallbackErr) };
    }
  }

  const lat = position.coords.latitude;
  const lng = position.coords.longitude;
  const accuracyMeters = Number.isFinite(position.coords.accuracy)
    ? Math.round(position.coords.accuracy)
    : undefined;

  const coordinates: GeoCoordinates = { lat, lng, accuracyMeters };
  const nearestWard = findNearestWard(lat, lng);

  // Reverse geocode via our server endpoint (gracefully falls back if offline)
  let address: string | null = null;
  let landmark: string | null = null;
  let area: string | null = null;
  let addressResolved = false;

  try {
    const res = await fetch(
      `/api/location/reverse?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(
        lng.toFixed(6),
      )}`,
      { cache: "no-store" },
    );
    if (res.ok) {
      const data = (await res.json()) as {
        resolved?: boolean;
        address?: string | null;
        landmark?: string | null;
        area?: string | null;
      };
      if (data.resolved && data.address) {
        address = data.address;
        landmark = data.landmark ?? null;
        area = data.area ?? null;
        addressResolved = true;
      }
    }
  } catch {
    // offline fallback handled below
  }

  const finalAddress =
    address ?? `GPS Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

  return {
    ok: true,
    coordinates,
    address: finalAddress,
    landmark,
    area,
    nearestWard,
    addressResolved,
  };
}
