import type {
  EvidenceAiAnalysis,
  EvidenceExifGps,
  EvidenceMetadata,
  EvidenceRawTag,
} from "@/types/dashboard";

const AI_SIGNATURE_RULES: Array<{ pattern: RegExp; tool: string }> = [
  { pattern: /trainedAlgorithmicMedia/i, tool: "C2PA AI Content Credential" },
  { pattern: /compositeWithTrainedAlgorithmicMedia/i, tool: "C2PA AI Composite" },
  { pattern: /\bc2pa\.actions\b/i, tool: "C2PA Content Credentials" },
  { pattern: /\bmidjourney\b/i, tool: "Midjourney" },
  { pattern: /\bdall[\s-]?e\b/i, tool: "DALL-E (OpenAI)" },
  { pattern: /\bopenai\b|\bchatgpt\b/i, tool: "OpenAI / ChatGPT Image" },
  { pattern: /stable[\s_-]?diffusion|automatic1111|\ba1111\b/i, tool: "Stable Diffusion" },
  { pattern: /\bcomfyui\b/i, tool: "ComfyUI" },
  { pattern: /adobe\s*firefly|\bfirefly\b/i, tool: "Adobe Firefly" },
  { pattern: /google\s*imagen|\bimagen\s*\d?\b|\bsynthid\b/i, tool: "Google Imagen / SynthID" },
  {
    pattern: /made\s+with\s+google\s+ai|google\s+generative\s+ai|gemini[\s_-]*(image|flash|pro)?/i,
    tool: "Google Gemini AI",
  },
  { pattern: /\bflux[\s.-]*(dev|schnell|pro|1)\b|black\s*forest\s*labs/i, tool: "FLUX AI" },
  { pattern: /\bideogram\b/i, tool: "Ideogram AI" },
  { pattern: /\bleonardo[\s.-]?ai\b/i, tool: "Leonardo AI" },
  { pattern: /\bplayground[\s.-]?ai\b/i, tool: "Playground AI" },
  { pattern: /bing\s*image\s*creator|microsoft\s*designer/i, tool: "Bing / Microsoft AI" },
  { pattern: /\binvokeai\b/i, tool: "InvokeAI" },
  { pattern: /\bnovelai\b/i, tool: "NovelAI" },
  { pattern: /\bdreamstudio\b|\bstability[\s.-]?ai\b/i, tool: "Stability AI" },
  { pattern: /\brunwayml\b|\brunway\s*gen/i, tool: "Runway AI" },
  { pattern: /\brecraft\b/i, tool: "Recraft AI" },
  { pattern: /\bmeta\s*ai\b|imagined\s+with\s+ai/i, tool: "Meta AI" },
  { pattern: /\bgrok\b|\bxai\b/i, tool: "Grok / xAI" },
  { pattern: /\bnano\s*banana\b/i, tool: "Nano Banana AI" },
  { pattern: /Steps:\s*\d+,\s*Sampler:/i, tool: "Stable Diffusion (Prompt Params)" },
];

const FILENAME_AI_HINT =
  /(midjourney|dall[-_]?e|chatgpt[-_\s]?image|gemini[-_\s]?generated|stable[-_]?diffusion|comfyui|firefly|imagen|ai[-_\s]?generated|flux[-_\s]?|leonardo[-_\s]?ai)/i;

const ORIENTATION_LABELS: Record<number, string> = {
  1: "Normal (0°)",
  2: "Mirrored Horizontal",
  3: "Rotated 180°",
  4: "Mirrored Vertical",
  5: "Mirrored + 270°",
  6: "Rotated 90° CW",
  7: "Mirrored + 90°",
  8: "Rotated 270° CW",
};

const EXPOSURE_PROGRAM_LABELS: Record<number, string> = {
  0: "Not Defined",
  1: "Manual",
  2: "Normal Program",
  3: "Aperture Priority",
  4: "Shutter Priority",
  5: "Creative",
  6: "Action",
  7: "Portrait",
  8: "Landscape",
};

const METERING_MODE_LABELS: Record<number, string> = {
  0: "Unknown",
  1: "Average",
  2: "Center-Weighted",
  3: "Spot",
  4: "Multi-Spot",
  5: "Multi-Segment / Pattern",
  6: "Partial",
};

function decodeLatin1(bytes: Uint8Array, start: number, length: number): string {
  const end = Math.min(bytes.length, start + length);
  let out = "";
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function decodeUtf8Safe(bytes: Uint8Array, start: number, length: number): string {
  const slice = bytes.subarray(start, Math.min(bytes.length, start + length));
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(slice);
  } catch {
    return decodeLatin1(bytes, start, length);
  }
}

function cleanText(raw: string): string {
  return raw.replace(/\u0000/g, "").replace(/[\u0001-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

function readUint16(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset < 0 || offset + 2 > view.byteLength) return 0;
  return view.getUint16(offset, littleEndian);
}

function readUint32(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset < 0 || offset + 4 > view.byteLength) return 0;
  return view.getUint32(offset, littleEndian);
}

function readInt32(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset < 0 || offset + 4 > view.byteLength) return 0;
  return view.getInt32(offset, littleEndian);
}

function readRational(view: DataView, offset: number, littleEndian: boolean, signed = false): number {
  if (offset < 0 || offset + 8 > view.byteLength) return 0;
  const num = signed ? readInt32(view, offset, littleEndian) : readUint32(view, offset, littleEndian);
  const den = signed ? readInt32(view, offset + 4, littleEndian) : readUint32(view, offset + 4, littleEndian);
  if (!den) return 0;
  return num / den;
}

function readShortOrLongValue(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  type: number,
  count: number,
  littleEndian: boolean,
): number | undefined {
  if (type === 3) {
    // SHORT (uint16)
    return readUint16(view, entryOffset + 8, littleEndian);
  }
  if (type === 4) {
    // LONG (uint32)
    return readUint32(view, entryOffset + 8, littleEndian);
  }
  if (type === 1 && count >= 1) {
    return view.getUint8(entryOffset + 8);
  }
  if (type === 5 || type === 10) {
    const valOffset = tiffStart + readUint32(view, entryOffset + 8, littleEndian);
    return readRational(view, valOffset, littleEndian, type === 10);
  }
  return undefined;
}

function readTiffString(
  bytes: Uint8Array,
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  count: number,
  littleEndian: boolean,
): string {
  if (count <= 0 || count > 4096) return "";
  const dataOffset =
    count <= 4 ? entryOffset + 8 : tiffStart + readUint32(view, entryOffset + 8, littleEndian);
  if (dataOffset < 0 || dataOffset >= bytes.length) return "";
  return cleanText(decodeUtf8Safe(bytes, dataOffset, Math.min(count, bytes.length - dataOffset)));
}

function formatExposureTime(seconds: number): string | undefined {
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  if (seconds >= 1) return `${Number(seconds.toFixed(2))} s`;
  const denom = Math.round(1 / seconds);
  return denom > 0 ? `1/${denom} s` : `${seconds.toFixed(4)} s`;
}

function decodeFlashLabel(val: number): string {
  const fired = (val & 0x01) === 1;
  const auto = (val & 0x18) === 0x18;
  const compulsoryOff = (val & 0x18) === 0x10;
  if (fired && auto) return "Fired (Auto)";
  if (fired) return "Fired";
  if (compulsoryOff) return "Did not fire (Forced Off)";
  if (auto) return "Did not fire (Auto)";
  return "Did not fire";
}

interface ParsedExif {
  cameraMake?: string;
  cameraModel?: string;
  lensMake?: string;
  lensModel?: string;
  exposureTime?: string;
  fNumber?: string;
  iso?: number;
  focalLength?: string;
  focalLength35mm?: string;
  flash?: string;
  whiteBalance?: string;
  exposureProgram?: string;
  meteringMode?: string;
  orientation?: string;
  colorSpace?: string;
  dpi?: string;
  software?: string;
  artist?: string;
  copyright?: string;
  imageDescription?: string;
  userComment?: string;
  dateTimeOriginal?: string;
  dateTimeDigitized?: string;
  dateTimeModifiedExif?: string;
  offsetTimeOriginal?: string;
  exifGps?: EvidenceExifGps;
}

function parseTiffExif(bytes: Uint8Array, tiffStart: number): ParsedExif {
  const out: ParsedExif = {};
  if (tiffStart + 8 > bytes.length) return out;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const byteOrder = decodeLatin1(bytes, tiffStart, 2);
  const littleEndian = byteOrder === "II";
  if (!littleEndian && byteOrder !== "MM") return out;

  const magic = readUint16(view, tiffStart + 2, littleEndian);
  if (magic !== 42) return out;

  const ifd0Offset = tiffStart + readUint32(view, tiffStart + 4, littleEndian);
  let exifIfdOffset = 0;
  let gpsIfdOffset = 0;
  let xRes = 0;
  let yRes = 0;
  let resUnit = 2; // 2 = inches (DPI), 3 = cm

  const readIfd = (
    offset: number,
    handler: (tag: number, type: number, count: number, entryOffset: number) => void,
  ) => {
    if (offset <= 0 || offset + 2 > bytes.length) return;
    const entries = Math.min(readUint16(view, offset, littleEndian), 250);
    for (let i = 0; i < entries; i++) {
      const entryOffset = offset + 2 + i * 12;
      if (entryOffset + 12 > bytes.length) break;
      const tag = readUint16(view, entryOffset, littleEndian);
      const type = readUint16(view, entryOffset + 2, littleEndian);
      const count = readUint32(view, entryOffset + 4, littleEndian);
      handler(tag, type, count, entryOffset);
    }
  };

  readIfd(ifd0Offset, (tag, type, count, entryOffset) => {
    if (tag === 0x010f) {
      out.cameraMake = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x0110) {
      out.cameraModel = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x0112) {
      const ori = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
      if (ori !== undefined) out.orientation = ORIENTATION_LABELS[ori] ?? `Code ${ori}`;
    } else if (tag === 0x011a) {
      const val = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
      if (val && Number.isFinite(val)) xRes = Math.round(val);
    } else if (tag === 0x011b) {
      const val = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
      if (val && Number.isFinite(val)) yRes = Math.round(val);
    } else if (tag === 0x0128) {
      const val = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
      if (val) resUnit = val;
    } else if (tag === 0x0131) {
      out.software = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x0132) {
      out.dateTimeModifiedExif = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x013b) {
      out.artist = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x8298) {
      out.copyright = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x010e) {
      out.imageDescription = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
    } else if (tag === 0x8769) {
      exifIfdOffset = tiffStart + readUint32(view, entryOffset + 8, littleEndian);
    } else if (tag === 0x8825) {
      gpsIfdOffset = tiffStart + readUint32(view, entryOffset + 8, littleEndian);
    }
  });

  if (xRes > 0 && yRes > 0) {
    const unit = resUnit === 3 ? "px/cm" : "DPI";
    out.dpi = xRes === yRes ? `${xRes} ${unit}` : `${xRes} × ${yRes} ${unit}`;
  }

  if (exifIfdOffset > tiffStart) {
    readIfd(exifIfdOffset, (tag, type, count, entryOffset) => {
      if (tag === 0x829a) {
        const exp = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (exp) out.exposureTime = formatExposureTime(exp);
      } else if (tag === 0x829d) {
        const fn = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (fn && Number.isFinite(fn) && fn > 0 && fn < 128) {
          out.fNumber = `f/${Number(fn.toFixed(1))}`;
        }
      } else if (tag === 0x8822) {
        const prog = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (prog !== undefined && EXPOSURE_PROGRAM_LABELS[prog]) {
          out.exposureProgram = EXPOSURE_PROGRAM_LABELS[prog];
        }
      } else if (tag === 0x8827) {
        const isoVal = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (isoVal && isoVal > 0 && isoVal < 5_000_000) out.iso = Math.round(isoVal);
      } else if (tag === 0x9003) {
        const dt = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
        if (dt) out.dateTimeOriginal = dt;
      } else if (tag === 0x9004) {
        const dt = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
        if (dt) out.dateTimeDigitized = dt;
      } else if (tag === 0x9011) {
        const off = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
        if (off) out.offsetTimeOriginal = off;
      } else if (tag === 0x9207) {
        const mm = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (mm !== undefined && METERING_MODE_LABELS[mm]) {
          out.meteringMode = METERING_MODE_LABELS[mm];
        }
      } else if (tag === 0x9209) {
        const fl = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (fl !== undefined) out.flash = decodeFlashLabel(fl);
      } else if (tag === 0x920a) {
        const fl = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (fl && Number.isFinite(fl) && fl > 0 && fl < 5000) {
          out.focalLength = `${Number(fl.toFixed(1))} mm`;
        }
      } else if (tag === 0x9286) {
        const comment = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
        if (comment) out.userComment = comment.replace(/^ASCII\s*/i, "").trim();
      } else if (tag === 0xa001) {
        const cs = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (cs === 1) out.colorSpace = "sRGB";
        else if (cs === 65535) out.colorSpace = "Uncalibrated / Wide Gamut";
      } else if (tag === 0xa403) {
        const wb = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (wb === 0) out.whiteBalance = "Auto";
        else if (wb === 1) out.whiteBalance = "Manual";
      } else if (tag === 0xa405) {
        const fl35 = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (fl35 && fl35 > 0 && fl35 < 5000) out.focalLength35mm = `${Math.round(fl35)} mm (35mm eq.)`;
      } else if (tag === 0xa433) {
        out.lensMake = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
      } else if (tag === 0xa434) {
        out.lensModel = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
      }
    });
  }

  if (gpsIfdOffset > tiffStart) {
    let latRef = "N";
    let lngRef = "E";
    let latVal: number | null = null;
    let lngVal: number | null = null;
    let altRef = 0;
    let altVal: number | undefined;
    let gpsDateStamp: string | undefined;
    let gpsTimeStamp: string | undefined;

    const readTripleRational = (entryOffset: number): [number, number, number] | null => {
      const valOffset = tiffStart + readUint32(view, entryOffset + 8, littleEndian);
      if (valOffset + 24 > bytes.length) return null;
      const a = readRational(view, valOffset, littleEndian);
      const b = readRational(view, valOffset + 8, littleEndian);
      const c = readRational(view, valOffset + 16, littleEndian);
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return null;
      return [a, b, c];
    };

    readIfd(gpsIfdOffset, (tag, type, count, entryOffset) => {
      if (tag === 0x0001) {
        latRef = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian) || "N";
      } else if (tag === 0x0002 && count >= 3) {
        const dms = readTripleRational(entryOffset);
        if (dms) latVal = dms[0] + dms[1] / 60 + dms[2] / 3600;
      } else if (tag === 0x0003) {
        lngRef = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian) || "E";
      } else if (tag === 0x0004 && count >= 3) {
        const dms = readTripleRational(entryOffset);
        if (dms) lngVal = dms[0] + dms[1] / 60 + dms[2] / 3600;
      } else if (tag === 0x0005) {
        const v = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (v !== undefined) altRef = v;
      } else if (tag === 0x0006) {
        const v = readShortOrLongValue(view, tiffStart, entryOffset, type, count, littleEndian);
        if (v !== undefined && Number.isFinite(v) && v >= 0 && v < 50000) {
          altVal = Number((altRef === 1 ? -v : v).toFixed(1));
        }
      } else if (tag === 0x0007 && count >= 3) {
        const hms = readTripleRational(entryOffset);
        if (hms) {
          const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
          gpsTimeStamp = `${pad(hms[0])}:${pad(hms[1])}:${pad(hms[2])} UTC`;
        }
      } else if (tag === 0x001d) {
        const d = readTiffString(bytes, view, tiffStart, entryOffset, count, littleEndian);
        if (d) gpsDateStamp = d;
      }
    });

    if (latVal !== null && lngVal !== null) {
      const signedLat = latRef.toUpperCase() === "S" ? -latVal : latVal;
      const signedLng = lngRef.toUpperCase() === "W" ? -lngVal : lngVal;
      if (
        signedLat >= -90 &&
        signedLat <= 90 &&
        signedLng >= -180 &&
        signedLng <= 180 &&
        (Math.abs(signedLat) > 0.0001 || Math.abs(signedLng) > 0.0001)
      ) {
        out.exifGps = {
          lat: Number(signedLat.toFixed(6)),
          lng: Number(signedLng.toFixed(6)),
          altitudeMeters: altVal,
          gpsDateStamp,
          gpsTimeStamp,
        };
      }
    }
  }

  return out;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatio(width?: number, height?: number): string | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined;
  const d = gcd(width, height);
  const w = Math.round(width / d);
  const h = Math.round(height / d);
  if (w > 32 || h > 32) {
    return `${(width / height).toFixed(2)}:1`;
  }
  return `${w}:${h}`;
}

export function formatMegapixels(width?: number, height?: number): string | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined;
  const mp = (width * height) / 1_000_000;
  return mp < 0.1 ? `${mp.toFixed(3)} MP` : `${mp.toFixed(2)} MP`;
}

export function formatBitsPerPixel(
  fileSizeBytes?: number,
  width?: number,
  height?: number,
): string | undefined {
  if (!fileSizeBytes || !width || !height || width <= 0 || height <= 0) return undefined;
  const bpp = (fileSizeBytes * 8) / (width * height);
  return `${bpp.toFixed(2)} bpp`;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractXmlTag(xml: string, tagName: string): string | undefined {
  const attrRe = new RegExp(`${tagName}\\s*=\\s*"([^"]+)"`, "i");
  const attrMatch = xml.match(attrRe);
  if (attrMatch?.[1]) return cleanText(attrMatch[1]);
  const elemRe = new RegExp(`<${tagName}[^>]*>([^<]+)</${tagName}>`, "i");
  const elemMatch = xml.match(elemRe);
  if (elemMatch?.[1]) return cleanText(elemMatch[1]);
  return undefined;
}

export function extractImageMetadataFromBytes(
  bytes: Uint8Array,
  info: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    lastModifiedIso?: string;
    width?: number;
    height?: number;
  },
): EvidenceMetadata {
  let width = info.width;
  let height = info.height;
  let colorDepth: string | undefined;
  let hasAlpha: boolean | undefined;
  let dpi: string | undefined;
  let hasExif = false;
  let hasXmp = false;
  let hasIccProfile = false;
  let hasIptc = false;
  let hasC2pa = false;
  let parsedExif: ParsedExif = {};
  const textSnippets: string[] = [];
  const rawTags: EvidenceRawTag[] = [];

  const pushRawTag = (key: string, value: string) => {
    const cleanKey = cleanText(key).slice(0, 64);
    const cleanVal = cleanText(value).slice(0, 220);
    if (!cleanKey || !cleanVal) return;
    if (rawTags.length >= 10) return;
    if (rawTags.some((t) => t.key === cleanKey && t.value === cleanVal)) return;
    rawTags.push({ key: cleanKey, value: cleanVal });
  };

  const isJpeg = bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng =
    bytes.length > 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isWebp =
    bytes.length > 16 &&
    decodeLatin1(bytes, 0, 4) === "RIFF" &&
    decodeLatin1(bytes, 8, 4) === "WEBP";

  if (isJpeg) {
    let offset = 2;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let segments = 0;

    while (offset + 4 < bytes.length && segments < 250) {
      segments += 1;
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
      if (offset >= bytes.length) break;
      const marker = bytes[offset];
      offset += 1;

      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;

      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > bytes.length) break;
      const payloadStart = offset + 2;
      const payloadLen = segLen - 2;

      if (marker === 0xe0 && payloadLen >= 12) {
        // JFIF APP0 DPI fallback
        const id = decodeLatin1(bytes, payloadStart, 5);
        if (id === "JFIF\0") {
          const units = bytes[payloadStart + 7];
          const xDensity = view.getUint16(payloadStart + 8, false);
          const yDensity = view.getUint16(payloadStart + 10, false);
          if (units === 1 && xDensity > 0 && yDensity > 0 && !dpi) {
            dpi = xDensity === yDensity ? `${xDensity} DPI` : `${xDensity} × ${yDensity} DPI`;
          }
        }
      } else if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && payloadLen >= 6) {
        const precision = bytes[payloadStart];
        height = height || view.getUint16(payloadStart + 1, false);
        width = width || view.getUint16(payloadStart + 3, false);
        const components = bytes[payloadStart + 5];
        if (!colorDepth && precision > 0 && components > 0) {
          const mode =
            components === 3 ? "YCbCr/RGB" : components === 1 ? "Grayscale" : components === 4 ? "CMYK" : `${components}ch`;
          colorDepth = `${precision * components}-bit (${mode})`;
          hasAlpha = false;
        }
      } else if (marker === 0xe1 && payloadLen > 6) {
        const header6 = decodeLatin1(bytes, payloadStart, 6);
        if (header6 === "Exif\0\0") {
          hasExif = true;
          parsedExif = parseTiffExif(bytes, payloadStart + 6);
        } else {
          const xmpPrefix = decodeLatin1(bytes, payloadStart, Math.min(29, payloadLen));
          if (xmpPrefix.startsWith("http://ns.adobe.com/xap/1.0/")) {
            hasXmp = true;
            const xmpStr = decodeUtf8Safe(
              bytes,
              payloadStart + 29,
              Math.min(payloadLen - 29, 32768),
            );
            textSnippets.push(xmpStr);
            const creatorTool =
              extractXmlTag(xmpStr, "xmp:CreatorTool") ||
              extractXmlTag(xmpStr, "tiff:Software") ||
              extractXmlTag(xmpStr, "Software");
            if (creatorTool) {
              if (!parsedExif.software) parsedExif.software = creatorTool;
              pushRawTag("XMP CreatorTool", creatorTool);
            }
            const digitalSource = extractXmlTag(xmpStr, "iptcExt:DigitalSourceType");
            if (digitalSource) pushRawTag("IPTC DigitalSourceType", digitalSource);
            const credit = extractXmlTag(xmpStr, "photoshop:Credit");
            if (credit) pushRawTag("XMP Credit", credit);
            const createDate = extractXmlTag(xmpStr, "xmp:CreateDate");
            if (createDate && !parsedExif.dateTimeOriginal) {
              parsedExif.dateTimeOriginal = createDate;
            }
          }
        }
      } else if (marker === 0xe2 && payloadLen > 12) {
        const id = decodeLatin1(bytes, payloadStart, 11);
        if (id === "ICC_PROFILE") hasIccProfile = true;
      } else if (marker === 0xed && payloadLen > 10) {
        const id = decodeLatin1(bytes, payloadStart, 13);
        if (id.startsWith("Photoshop 3.0")) hasIptc = true;
      } else if (marker === 0xeb) {
        const probe = decodeLatin1(bytes, payloadStart, Math.min(payloadLen, 8192));
        if (/c2pa|jumb/i.test(probe)) {
          hasC2pa = true;
          textSnippets.push(probe);
          pushRawTag("C2PA JUMBF", "Embedded Content Credentials block detected");
        }
      } else if (marker === 0xfe && payloadLen > 0) {
        const comment = decodeUtf8Safe(bytes, payloadStart, Math.min(payloadLen, 4096));
        textSnippets.push(comment);
        pushRawTag("JPEG Comment", comment);
      }

      offset += segLen;
    }
  } else if (isPng) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 8;
    let chunks = 0;

    while (offset + 12 <= bytes.length && chunks < 250) {
      chunks += 1;
      const chunkLen = view.getUint32(offset, false);
      const chunkType = decodeLatin1(bytes, offset + 4, 4);
      const dataStart = offset + 8;
      if (dataStart + chunkLen > bytes.length) break;

      if (chunkType === "IHDR" && chunkLen >= 10) {
        width = view.getUint32(dataStart, false);
        height = view.getUint32(dataStart + 4, false);
        const bitDepth = bytes[dataStart + 8];
        const colorType = bytes[dataStart + 9];
        const ctMap: Record<number, { label: string; ch: number; alpha: boolean }> = {
          0: { label: "Grayscale", ch: 1, alpha: false },
          2: { label: "RGB", ch: 3, alpha: false },
          3: { label: "Indexed Palette", ch: 1, alpha: false },
          4: { label: "Grayscale+Alpha", ch: 2, alpha: true },
          6: { label: "RGBA", ch: 4, alpha: true },
        };
        const infoCt = ctMap[colorType];
        if (infoCt) {
          colorDepth = `${bitDepth * infoCt.ch}-bit (${infoCt.label})`;
          hasAlpha = infoCt.alpha;
        }
      } else if (chunkType === "pHYs" && chunkLen >= 9) {
        const pxPerUnitX = view.getUint32(dataStart, false);
        const pxPerUnitY = view.getUint32(dataStart + 4, false);
        const unit = bytes[dataStart + 8];
        if (unit === 1 && pxPerUnitX > 0 && pxPerUnitY > 0) {
          const dpiX = Math.round(pxPerUnitX * 0.0254);
          const dpiY = Math.round(pxPerUnitY * 0.0254);
          if (dpiX > 0 && dpiY > 0) {
            dpi = dpiX === dpiY ? `${dpiX} DPI` : `${dpiX} × ${dpiY} DPI`;
          }
        }
      } else if (chunkType === "tIME" && chunkLen >= 7) {
        const yr = view.getUint16(dataStart, false);
        const mo = String(bytes[dataStart + 2]).padStart(2, "0");
        const dy = String(bytes[dataStart + 3]).padStart(2, "0");
        const hr = String(bytes[dataStart + 4]).padStart(2, "0");
        const mn = String(bytes[dataStart + 5]).padStart(2, "0");
        const sc = String(bytes[dataStart + 6]).padStart(2, "0");
        if (yr >= 1990 && yr <= 2100 && !parsedExif.dateTimeModifiedExif) {
          parsedExif.dateTimeModifiedExif = `${yr}-${mo}-${dy} ${hr}:${mn}:${sc} UTC`;
        }
      } else if (chunkType === "iCCP") {
        hasIccProfile = true;
      } else if (chunkType === "tEXt" || chunkType === "iTXt" || chunkType === "zTXt") {
        const chunkText = decodeUtf8Safe(bytes, dataStart, Math.min(chunkLen, 32768));
        textSnippets.push(chunkText);
        if (/com\.adobe\.xmp|xmpmeta/i.test(chunkText)) hasXmp = true;
        if (/c2pa/i.test(chunkText)) hasC2pa = true;

        const nullIdx = chunkText.indexOf("\0");
        if (nullIdx > 0) {
          const key = cleanText(chunkText.slice(0, nullIdx));
          const val = cleanText(chunkText.slice(nullIdx + 1));
          if (key.toLowerCase() === "software" && val && !parsedExif.software) {
            parsedExif.software = val.slice(0, 120);
          }
          if (key && val && !key.toLowerCase().includes("xmp")) {
            pushRawTag(`PNG ${key}`, val);
          }
        }
      } else if (chunkType === "eXIf" && chunkLen > 8) {
        hasExif = true;
        parsedExif = parseTiffExif(bytes, dataStart);
      } else if (chunkType === "caBX") {
        hasC2pa = true;
        textSnippets.push(decodeUtf8Safe(bytes, dataStart, Math.min(chunkLen, 8192)));
        pushRawTag("PNG caBX", "Embedded C2PA Content Credentials block");
      } else if (chunkType === "IEND") {
        break;
      }

      offset = dataStart + chunkLen + 4;
    }
  } else if (isWebp) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    let chunks = 0;

    while (offset + 8 <= bytes.length && chunks < 100) {
      chunks += 1;
      const chunkId = decodeLatin1(bytes, offset, 4);
      const chunkSize = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      if (dataStart + chunkSize > bytes.length) break;

      if (chunkId === "VP8X" && chunkSize >= 10) {
        const flags = bytes[dataStart];
        if (flags & 0x20) hasIccProfile = true;
        if (flags & 0x10) hasAlpha = true;
        if (flags & 0x08) hasExif = true;
        if (flags & 0x04) hasXmp = true;
        colorDepth = hasAlpha ? "32-bit (WebP RGBA)" : "24-bit (WebP RGB)";
      } else if (chunkId === "EXIF" && chunkSize > 8) {
        hasExif = true;
        const startsWithExif = decodeLatin1(bytes, dataStart, 6) === "Exif\0\0";
        parsedExif = parseTiffExif(bytes, startsWithExif ? dataStart + 6 : dataStart);
      } else if (chunkId === "XMP ") {
        hasXmp = true;
        const xmpStr = decodeUtf8Safe(bytes, dataStart, Math.min(chunkSize, 32768));
        textSnippets.push(xmpStr);
        const creator =
          extractXmlTag(xmpStr, "xmp:CreatorTool") || extractXmlTag(xmpStr, "tiff:Software");
        if (creator) {
          if (!parsedExif.software) parsedExif.software = creator;
          pushRawTag("XMP CreatorTool", creator);
        }
      } else if (chunkId === "ICCP") {
        hasIccProfile = true;
      } else if (chunkId === "C2PA") {
        hasC2pa = true;
        textSnippets.push(decodeUtf8Safe(bytes, dataStart, Math.min(chunkSize, 8192)));
        pushRawTag("WebP C2PA", "Embedded Content Credentials block");
      }

      offset = dataStart + chunkSize + (chunkSize % 2);
    }
  }

  const combinedMetaText = [
    parsedExif.software,
    parsedExif.imageDescription,
    parsedExif.userComment,
    parsedExif.cameraMake,
    parsedExif.cameraModel,
    ...textSnippets,
  ]
    .filter(Boolean)
    .join("\n");

  const aiTagsSet = new Set<string>();
  for (const rule of AI_SIGNATURE_RULES) {
    if (rule.pattern.test(combinedMetaText)) {
      aiTagsSet.add(rule.tool);
    }
  }

  const filenameAiMatch = info.fileName.match(FILENAME_AI_HINT);
  if (filenameAiMatch?.[1]) {
    aiTagsSet.add(`Filename hint (${filenameAiMatch[1]})`);
  }

  if (/\bc2pa\b|trainedAlgorithmicMedia/i.test(combinedMetaText)) {
    hasC2pa = true;
  }

  const aiMetadataTags = Array.from(aiTagsSet);
  const strongAiTags = aiMetadataTags.filter((tag) => !tag.startsWith("Filename hint"));

  const preliminarySignals: string[] = [];
  let preliminaryAi: EvidenceAiAnalysis;

  if (strongAiTags.length > 0) {
    preliminarySignals.push(`Embedded AI metadata detected: ${strongAiTags.join(", ")}.`);
    if (hasC2pa) preliminarySignals.push("C2PA / Content Credentials provenance header found.");
    preliminaryAi = {
      verdict: "AI_GENERATED",
      confidence: 97,
      label: "AI Generated Image",
      detectedTool: strongAiTags[0],
      method: "metadata",
      signals: preliminarySignals,
      analyzedAtIso: new Date().toISOString(),
    };
  } else if (parsedExif.cameraMake || parsedExif.cameraModel) {
    const cam = [parsedExif.cameraMake, parsedExif.cameraModel].filter(Boolean).join(" ");
    preliminarySignals.push(`Camera EXIF header present: ${cam}.`);
    if (parsedExif.dateTimeOriginal) {
      preliminarySignals.push(`Original capture time: ${parsedExif.dateTimeOriginal}.`);
    }
    if (parsedExif.exifGps) {
      preliminarySignals.push(
        `Embedded EXIF GPS: ${parsedExif.exifGps.lat}, ${parsedExif.exifGps.lng}.`,
      );
    }
    preliminaryAi = {
      verdict: "LIKELY_REAL",
      confidence: 78,
      label: "Camera EXIF Verified",
      method: "metadata",
      signals: preliminarySignals,
      analyzedAtIso: new Date().toISOString(),
    };
  } else {
    if (filenameAiMatch?.[1]) {
      preliminarySignals.push(`Filename matches AI generator pattern (${filenameAiMatch[1]}).`);
    }
    preliminarySignals.push(
      "No camera EXIF metadata found (common in AI images or messaging downloads).",
    );
    preliminaryAi = {
      verdict: filenameAiMatch ? "AI_GENERATED" : "UNCERTAIN",
      confidence: filenameAiMatch ? 72 : 50,
      label: filenameAiMatch ? "Likely AI Generated" : "No Camera EXIF",
      detectedTool: filenameAiMatch?.[1],
      method: "metadata",
      signals: preliminarySignals,
      analyzedAtIso: new Date().toISOString(),
    };
  }

  const ext = info.fileName.includes(".")
    ? info.fileName.split(".").pop()?.toUpperCase().slice(0, 12)
    : undefined;

  return {
    mimeType: info.mimeType,
    fileExtension: ext,
    fileSizeBytes: info.fileSizeBytes,
    width,
    height,
    megapixels: formatMegapixels(width, height),
    aspectRatio: formatAspectRatio(width, height),
    colorDepth,
    bitsPerPixel: formatBitsPerPixel(info.fileSizeBytes, width, height),
    dpi: parsedExif.dpi || dpi,
    hasAlpha,
    lastModifiedIso: info.lastModifiedIso,
    uploadedAtIso: new Date().toISOString(),
    cameraMake: parsedExif.cameraMake || undefined,
    cameraModel: parsedExif.cameraModel || undefined,
    lensMake: parsedExif.lensMake || undefined,
    lensModel: parsedExif.lensModel || undefined,
    exposureTime: parsedExif.exposureTime,
    fNumber: parsedExif.fNumber,
    iso: parsedExif.iso,
    focalLength: parsedExif.focalLength,
    focalLength35mm: parsedExif.focalLength35mm,
    flash: parsedExif.flash,
    whiteBalance: parsedExif.whiteBalance,
    exposureProgram: parsedExif.exposureProgram,
    meteringMode: parsedExif.meteringMode,
    orientation: parsedExif.orientation,
    colorSpace: parsedExif.colorSpace,
    software: parsedExif.software || undefined,
    artist: parsedExif.artist || undefined,
    copyright: parsedExif.copyright || undefined,
    imageDescription: parsedExif.imageDescription || undefined,
    dateTimeOriginal: parsedExif.dateTimeOriginal || undefined,
    dateTimeDigitized: parsedExif.dateTimeDigitized || undefined,
    dateTimeModifiedExif: parsedExif.dateTimeModifiedExif || undefined,
    offsetTimeOriginal: parsedExif.offsetTimeOriginal || undefined,
    hasExif,
    hasXmp,
    hasIccProfile,
    hasIptc,
    hasC2pa,
    exifGps: parsedExif.exifGps,
    aiMetadataTags: aiMetadataTags.length > 0 ? aiMetadataTags : undefined,
    rawTextChunks: rawTags.length > 0 ? rawTags : undefined,
    aiAnalysis: preliminaryAi,
  };
}

export async function computeSha256Prefix(bytes: Uint8Array): Promise<string | undefined> {
  if (typeof crypto === "undefined" || !crypto.subtle) return undefined;
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest("SHA-256", copy);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  } catch {
    return undefined;
  }
}

export async function createCompressedPreviewDataUrl(
  file: File,
  maxDim = 760,
  quality = 0.75,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) return null;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const naturalWidth = img.naturalWidth || img.width;
        const naturalHeight = img.naturalHeight || img.height;
        const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight, 1));
        const targetW = Math.max(1, Math.round(naturalWidth * scale));
        const targetH = Math.max(1, Math.round(naturalHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length > 420_000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.56);
        }
        URL.revokeObjectURL(objectUrl);
        resolve({ dataUrl, width: naturalWidth, height: naturalHeight });
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export async function analyzeEvidenceFileOnClient(file: File): Promise<{
  previewDataUrl?: string;
  metadata: EvidenceMetadata;
}> {
  const lastModifiedIso = file.lastModified
    ? new Date(file.lastModified).toISOString()
    : undefined;
  const uploadedAtIso = new Date().toISOString();

  const isImage = file.type.startsWith("image/");
  const rawBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(rawBuffer);
  const sha256Prefix = await computeSha256Prefix(bytes);

  if (!isImage) {
    return {
      metadata: {
        mimeType: file.type || "application/pdf",
        fileExtension: file.name.split(".").pop()?.toUpperCase().slice(0, 12),
        fileSizeBytes: file.size,
        lastModifiedIso,
        uploadedAtIso,
        sha256Prefix,
        aiAnalysis: {
          verdict: "NOT_APPLICABLE",
          confidence: 0,
          label: "Document (PDF)",
          method: "none",
          signals: ["PDF attachment — AI image authenticity check applies to photos."],
          analyzedAtIso: uploadedAtIso,
        },
      },
    };
  }

  const compressed = await createCompressedPreviewDataUrl(file);
  const extracted = extractImageMetadataFromBytes(bytes, {
    fileName: file.name,
    mimeType: file.type || "image/jpeg",
    fileSizeBytes: file.size,
    lastModifiedIso,
    width: compressed?.width,
    height: compressed?.height,
  });

  const finalW = compressed?.width ?? extracted.width;
  const finalH = compressed?.height ?? extracted.height;

  const baseMetadata: EvidenceMetadata = {
    ...extracted,
    width: finalW,
    height: finalH,
    megapixels: formatMegapixels(finalW, finalH),
    aspectRatio: formatAspectRatio(finalW, finalH),
    bitsPerPixel: formatBitsPerPixel(file.size, finalW, finalH),
    uploadedAtIso,
    sha256Prefix,
  };

  if (!compressed?.dataUrl) {
    return { metadata: baseMetadata };
  }

  try {
    const res = await fetch("/api/evidence/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: baseMetadata.mimeType,
        fileSizeBytes: file.size,
        width: baseMetadata.width,
        height: baseMetadata.height,
        lastModifiedIso,
        previewDataUrl: compressed.dataUrl,
        extractedMetadata: baseMetadata,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        aiAnalysis?: EvidenceAiAnalysis;
        resolvedExifAddress?: string | null;
      };
      const mergedGps =
        baseMetadata.exifGps && data.resolvedExifAddress
          ? { ...baseMetadata.exifGps, resolvedAddress: data.resolvedExifAddress }
          : baseMetadata.exifGps;

      return {
        previewDataUrl: compressed.dataUrl,
        metadata: {
          ...baseMetadata,
          exifGps: mergedGps,
          aiAnalysis: data.aiAnalysis ?? baseMetadata.aiAnalysis,
        },
      };
    }
  } catch {
    // Gracefully keep local metadata analysis when network/API is unavailable
  }

  return {
    previewDataUrl: compressed.dataUrl,
    metadata: baseMetadata,
  };
}
