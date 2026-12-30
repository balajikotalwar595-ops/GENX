/**
 * Strips direct personal identifiers and exact GPS coordinates from free text
 * BEFORE sending citizen messages to an external LLM.
 * Never mutates the citizen's local draft fields.
 */

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

// Matches Indian/international mobile/landline numbers (10-13 digits with optional separators).
const PHONE_RE = /(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,11}\d(?!\d)/g;

// Matches 12-digit Aadhaar-like identifiers with optional spaces/hyphens.
const AADHAAR_RE = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;

// Matches decimal coordinate pairs like "19.0760, 72.8777" or "19.07609 72.87771".
const COORDS_PAIR_RE = /[-+]?(?:[1-8]?\d(?:\.\d{3,})|90(?:\.0{3,}))\s*[,;\s]\s*[-+]?(?:180(?:\.0{3,})|(?:1[0-7]\d|\d{1,2})(?:\.\d{3,}))/g;

// Matches labeled single coordinate values ("lat: 19.076", "lng 72.877").
const LABELED_COORD_RE = /\b(?:lat(?:itude)?|lng|lon(?:gitude)?)\s*[:=]?\s*[-+]?\d{1,3}\.\d{3,}/gi;

export function redactPiiForLlm(input: string): string {
  return input
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(COORDS_PAIR_RE, "[redacted-coords]")
    .replace(LABELED_COORD_RE, "[redacted-coord]")
    .replace(AADHAAR_RE, "[redacted-id]")
    .replace(PHONE_RE, "[redacted-phone]");
}
