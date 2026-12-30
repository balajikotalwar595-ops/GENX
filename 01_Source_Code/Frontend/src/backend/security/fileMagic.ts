/**
 * Binary magic-byte validation for uploaded images (JPEG/PNG/WebP) and PDFs.
 * Never trust declared MIME types or file extensions alone.
 */

const JPEG_HEADER = [0xff, 0xd8, 0xff];
const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF_HEADER = [0x52, 0x49, 0x46, 0x46]; // "RIFF"
const WEBP_HEADER = [0x57, 0x45, 0x42, 0x50]; // "WEBP"
const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

function startsWithBytes(buf: Uint8Array, expected: readonly number[], offset = 0): boolean {
  if (buf.length < offset + expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (buf[offset + i] !== expected[i]) return false;
  }
  return true;
}

export function detectMagicMimeType(bytes: Uint8Array):
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "application/pdf"
  | null {
  if (startsWithBytes(bytes, JPEG_HEADER, 0)) return "image/jpeg";
  if (startsWithBytes(bytes, PNG_HEADER, 0)) return "image/png";
  if (startsWithBytes(bytes, RIFF_HEADER, 0) && startsWithBytes(bytes, WEBP_HEADER, 8)) {
    return "image/webp";
  }
  if (startsWithBytes(bytes, PDF_HEADER, 0)) return "application/pdf";
  return null;
}

export function hasValidImageMagicBytes(bytes: Uint8Array, declaredMime?: string): boolean {
  const detected = detectMagicMimeType(bytes);
  if (detected !== "image/jpeg" && detected !== "image/png" && detected !== "image/webp") {
    return false;
  }
  if (!declaredMime) return true;
  const normalized = declaredMime.trim().toLowerCase() === "image/jpg"
    ? "image/jpeg"
    : declaredMime.trim().toLowerCase();
  return normalized === detected;
}

export function hasValidPdfMagicBytes(bytes: Uint8Array): boolean {
  return detectMagicMimeType(bytes) === "application/pdf";
}

export function validateImageDataUrlMagicBytes(dataUrl: string): boolean {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return false;
  const declaredMime = match[1].toLowerCase();
  const base64Prefix = match[2].slice(0, 48); // Only decode first ~36 bytes needed for header check
  const paddedPrefix = base64Prefix.slice(0, Math.floor(base64Prefix.length / 4) * 4);
  if (paddedPrefix.length < 16) return false;
  try {
    const headerBytes = Buffer.from(paddedPrefix, "base64");
    return hasValidImageMagicBytes(headerBytes, declaredMime);
  } catch {
    return false;
  }
}

export function validatePdfDataUrlMagicBytes(dataUrl: string): boolean {
  const match = /^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return false;
  const base64Prefix = match[1].slice(0, 16);
  try {
    const headerBytes = Buffer.from(base64Prefix, "base64");
    return hasValidPdfMagicBytes(headerBytes);
  } catch {
    return false;
  }
}
