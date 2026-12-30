import { NextRequest } from "next/server";
import { z } from "zod";
import { checkRateLimit, secureJson, stripControlChars } from "@/backend/security/apiGuard";

export const dynamic = "force-dynamic";

const coordQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
});

interface NominatimAddress {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  village?: string;
  town?: string;
  city?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  amenity?: string;
  building?: string;
  shop?: string;
  leisure?: string;
  tourism?: string;
}

interface NominatimResponse {
  display_name?: string;
  name?: string;
  address?: NominatimAddress;
}

function buildCleanAddress(data: NominatimResponse): {
  address: string | null;
  landmark: string | null;
  area: string | null;
} {
  const addr = data.address;
  if (!addr) {
    const fallback = data.display_name ? stripControlChars(data.display_name).trim().slice(0, 220) : null;
    return { address: fallback, landmark: null, area: null };
  }

  const street = [addr.house_number, addr.road || addr.pedestrian].filter(Boolean).join(" ").trim();
  const locality = addr.neighbourhood || addr.quarter || addr.suburb || addr.village || "";
  const city = addr.city || addr.town || addr.city_district || addr.state_district || "";
  const parts = Array.from(
    new Set([street, locality, city, addr.postcode].map((s) => s?.trim()).filter(Boolean)),
  );

  const address =
    parts.length > 0
      ? stripControlChars(parts.join(", ")).slice(0, 220)
      : data.display_name
        ? stripControlChars(data.display_name).trim().slice(0, 220)
        : null;

  const rawLandmark =
    addr.amenity || addr.building || addr.leisure || addr.shop || addr.tourism || data.name || "";
  const cleanLandmark =
    rawLandmark && rawLandmark !== street && rawLandmark !== locality
      ? stripControlChars(rawLandmark).trim().slice(0, 120)
      : null;

  const area = locality || city ? stripControlChars(locality || city).trim().slice(0, 100) : null;

  return { address, landmark: cleanLandmark, area };
}

export async function GET(request: NextRequest) {
  const limited = checkRateLimit(request, "location-reverse", 60, 60_000);
  if (limited) return limited;

  const parsed = coordQuerySchema.safeParse({
    lat: request.nextUrl.searchParams.get("lat"),
    lng: request.nextUrl.searchParams.get("lng"),
  });

  if (!parsed.success) {
    return secureJson({ resolved: false, error: "Invalid latitude or longitude." }, 400);
  }

  const { lat, lng } = parsed.data;

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1`;

    const response = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": "NEXTCIV-CivicPlatform/1.0 (citizen-grievance-portal)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (!response.ok) {
      return secureJson({ resolved: false, address: null, landmark: null, area: null }, 200);
    }

    const payload = (await response.json()) as NominatimResponse;
    const { address, landmark, area } = buildCleanAddress(payload);

    return secureJson(
      {
        resolved: Boolean(address),
        address,
        landmark,
        area,
      },
      200,
    );
  } catch {
    // Graceful offline/timeout fallback — never breaks GPS coordinate capture.
    return secureJson({ resolved: false, address: null, landmark: null, area: null }, 200);
  }
}
