import { z } from "zod";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import { stripControlChars } from "@/backend/security/apiGuard";
import { validateImageDataUrlMagicBytes } from "@/backend/security/fileMagic";

const CATEGORY_VALUES = COMPLAINT_CATEGORIES as readonly [string, ...string[]];

const safeString = (min: number, max: number, minMessage?: string) =>
  z
    .string()
    .transform((v) => stripControlChars(v).trim())
    .pipe(
      minMessage
        ? z.string().min(min, minMessage).max(max)
        : z.string().min(min).max(max),
    );

const evidenceAiAnalysisSchema = z
  .object({
    verdict: z.enum(["AI_GENERATED", "LIKELY_REAL", "UNCERTAIN", "NOT_APPLICABLE"]),
    confidence: z.number().min(0).max(100),
    label: safeString(1, 100),
    detectedTool: z.string().max(120).optional(),
    method: z.enum(["metadata", "vision", "hybrid", "none"]),
    signals: z.array(z.string().max(240)).max(6).default([]),
    analyzedAtIso: z.string().max(64).optional(),
  })
  .strict();

const evidenceMetadataSchema = z
  .object({
    mimeType: z.string().max(80).optional(),
    fileExtension: z.string().max(16).optional(),
    fileSizeBytes: z.number().int().min(0).max(25 * 1024 * 1024).optional(),
    width: z.number().int().min(1).max(30000).optional(),
    height: z.number().int().min(1).max(30000).optional(),
    megapixels: z.string().max(24).optional(),
    aspectRatio: z.string().max(24).optional(),
    colorDepth: z.string().max(48).optional(),
    bitsPerPixel: z.string().max(24).optional(),
    dpi: z.string().max(40).optional(),
    hasAlpha: z.boolean().optional(),
    lastModifiedIso: z.string().max(64).optional(),
    uploadedAtIso: z.string().max(64).optional(),
    sha256Prefix: z.string().max(64).optional(),
    cameraMake: z.string().max(120).optional(),
    cameraModel: z.string().max(120).optional(),
    lensMake: z.string().max(120).optional(),
    lensModel: z.string().max(160).optional(),
    exposureTime: z.string().max(40).optional(),
    fNumber: z.string().max(32).optional(),
    iso: z.number().int().min(0).max(10_000_000).optional(),
    focalLength: z.string().max(32).optional(),
    focalLength35mm: z.string().max(32).optional(),
    flash: z.string().max(80).optional(),
    whiteBalance: z.string().max(40).optional(),
    exposureProgram: z.string().max(60).optional(),
    meteringMode: z.string().max(60).optional(),
    orientation: z.string().max(60).optional(),
    colorSpace: z.string().max(40).optional(),
    software: z.string().max(200).optional(),
    artist: z.string().max(160).optional(),
    copyright: z.string().max(200).optional(),
    imageDescription: z.string().max(300).optional(),
    dateTimeOriginal: z.string().max(80).optional(),
    dateTimeDigitized: z.string().max(80).optional(),
    dateTimeModifiedExif: z.string().max(80).optional(),
    offsetTimeOriginal: z.string().max(24).optional(),
    hasExif: z.boolean().optional(),
    hasXmp: z.boolean().optional(),
    hasIccProfile: z.boolean().optional(),
    hasIptc: z.boolean().optional(),
    hasC2pa: z.boolean().optional(),
    exifGps: z
      .object({
        lat: z.number().finite().min(-90).max(90),
        lng: z.number().finite().min(-180).max(180),
        altitudeMeters: z.number().finite().min(-1000).max(100000).optional(),
        gpsDateStamp: z.string().max(40).optional(),
        gpsTimeStamp: z.string().max(40).optional(),
        resolvedAddress: z.string().max(260).optional(),
      })
      .strict()
      .optional(),
    uploadLocation: z
      .object({
        address: z.string().max(300).optional(),
        ward: z.string().max(120).optional(),
        lat: z.number().finite().min(-90).max(90).optional(),
        lng: z.number().finite().min(-180).max(180).optional(),
      })
      .strict()
      .optional(),
    aiMetadataTags: z.array(z.string().max(120)).max(12).optional(),
    rawTextChunks: z
      .array(
        z
          .object({
            key: z.string().max(80),
            value: z.string().max(240),
          })
          .strict(),
      )
      .max(12)
      .optional(),
    aiAnalysis: evidenceAiAnalysisSchema.optional(),
  })
  .strict();

export const evidenceInputSchema = z
  .object({
    id: z.string().max(120).optional(),
    fileName: safeString(1, 255),
    kind: z.enum(["Photo", "Document"]).default("Photo"),
    sizeLabel: safeString(1, 40),
    note: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(300))
      .default("Attached by citizen during complaint submission."),
    mimeType: z.string().max(80).optional(),
    previewDataUrl: z
      .string()
      .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/)
      .max(500_000)
      .refine(validateImageDataUrlMagicBytes, {
        message: "Image content does not match declared JPEG, PNG, or WebP signature.",
      })
      .optional(),
    metadata: evidenceMetadataSchema.optional(),
  })
  .strict();

export const createComplaintSchema = z
  .object({
    title: safeString(5, 160, "Title must be at least 5 characters."),
    category: z.enum(CATEGORY_VALUES, { message: "Please select a valid category." }),
    priority: z.enum(["Low", "Medium", "High", "Critical"]).default("Medium"),
    description: safeString(20, 5000, "Description must be at least 20 characters."),
    ward: safeString(2, 120, "Ward is required."),
    location: safeString(4, 300, "Location must be at least 4 characters."),
    landmark: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(200))
      .optional()
      .or(z.literal("")),
    coordinates: z
      .object({
        lat: z.number().finite().min(-90).max(90),
        lng: z.number().finite().min(-180).max(180),
      })
      .strict(),
    evidence: z.array(evidenceInputSchema).max(4).default([]),
    submittedByUid: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(128))
      .optional(),
    submittedByName: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(160))
      .optional(),
    submittedByEmail: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().email().max(254))
      .optional()
      .or(z.literal("")),
    categoryId: z
      .string()
      .transform((v) => stripControlChars(v).trim().toUpperCase())
      .pipe(z.string().regex(/^C\d{3}$/, "Invalid policy category ID (expected e.g. C001)."))
      .optional()
      .or(z.literal("")),
    taluka: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(80))
      .optional()
      .or(z.literal("")),
    answersJson: z
      .record(
        z.string().min(1).max(64),
        z.union([z.string().max(500), z.number().finite(), z.boolean(), z.null()]),
      )
      .refine((obj) => Object.keys(obj).length <= 25, {
        message: "At most 25 policy answers are allowed.",
      })
      .optional(),
  })
  .strict();

export type CreateComplaintPayload = z.infer<typeof createComplaintSchema>;
