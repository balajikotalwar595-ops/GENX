import { z } from "zod";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import { stripControlChars } from "@/backend/security/apiGuard";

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
    answersJson: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export type CreateComplaintPayload = z.infer<typeof createComplaintSchema>;
