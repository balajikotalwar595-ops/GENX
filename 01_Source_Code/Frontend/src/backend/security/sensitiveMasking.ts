import type { EvidenceMetadata } from "@/types/dashboard";

/**
 * Broad taluka-level centroid coordinates for Nanded district so protected/sensitive
 * complaints never pin an exact home or street coordinate on officer maps or payloads.
 */
const NANDED_DISTRICT_CENTROID = { lat: 19.1383, lng: 77.321 } as const;

const TALUKA_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  ardhapur: { lat: 19.276, lng: 77.375 },
  bhokar: { lat: 19.222, lng: 77.669 },
  biloli: { lat: 18.774, lng: 77.728 },
  degloor: { lat: 18.549, lng: 77.577 },
  dharmabad: { lat: 18.895, lng: 77.854 },
  hadgaon: { lat: 19.493, lng: 77.664 },
  himayatnagar: { lat: 19.392, lng: 77.934 },
  kandhar: { lat: 18.899, lng: 77.199 },
  kinwat: { lat: 19.626, lng: 78.202 },
  loha: { lat: 19.013, lng: 77.105 },
  mahur: { lat: 19.839, lng: 77.916 },
  mudkhed: { lat: 19.163, lng: 77.515 },
  mukhed: { lat: 18.704, lng: 77.365 },
  naigaon: { lat: 18.847, lng: 77.525 },
  nanded: { lat: 19.1383, lng: 77.321 },
  umri: { lat: 19.051, lng: 77.648 },
};

export function resolveTalukaCentroid(taluka?: string | null): { lat: number; lng: number } {
  const key = (taluka ?? "").trim().toLowerCase();
  if (!key || key === "unclear" || key === "unspecified") {
    return { ...NANDED_DISTRICT_CENTROID };
  }
  const hit = TALUKA_CENTROIDS[key];
  return hit ? { ...hit } : { ...NANDED_DISTRICT_CENTROID };
}

export function formatMaskedTalukaLocation(taluka?: string | null): {
  ward: string;
  location: string;
  landmark: undefined;
} {
  const cleanTaluka =
    taluka && taluka.trim() && !/^(unclear|unspecified)$/i.test(taluka.trim())
      ? taluka.trim()
      : "Nanded District";
  return {
    ward: `${cleanTaluka} (Taluka-level)`,
    location: `[Protected locality — ${cleanTaluka} taluka level]`,
    landmark: undefined,
  };
}

/**
 * Strips identifying EXIF/XMP/IPTC fields (GPS coordinates, upload address, artist/owner name,
 * copyright, description, and raw text chunks) from evidence metadata.
 */
export function stripSensitiveEvidenceMetadata(
  metadata: EvidenceMetadata | null | undefined,
): EvidenceMetadata | undefined {
  if (!metadata || typeof metadata !== "object") return undefined;
  const copy: EvidenceMetadata = { ...metadata };
  delete copy.exifGps;
  delete copy.uploadLocation;
  delete copy.artist;
  delete copy.copyright;
  delete copy.imageDescription;
  delete copy.rawTextChunks;
  return copy;
}
