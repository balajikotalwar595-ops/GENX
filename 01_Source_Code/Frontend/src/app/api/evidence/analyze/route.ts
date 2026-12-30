import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { Output, generateText } from "ai";
import { z } from "zod";
import { requireAuth } from "@/backend/auth/firebaseAuth";
import { getPrisma } from "@/backend/database/prisma";
import { validateImageDataUrlMagicBytes } from "@/backend/security/fileMagic";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
  stripControlChars,
} from "@/backend/security/apiGuard";
import type { EvidenceAiAnalysis, EvidenceAiVerdict } from "@/types/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const analyzeRequestSchema = z.object({
  fileName: z
    .string()
    .transform((v) => stripControlChars(v).trim())
    .pipe(z.string().min(1).max(255)),
  mimeType: z.string().max(80).optional(),
  fileSizeBytes: z.number().int().min(0).max(25 * 1024 * 1024).optional(),
  width: z.number().int().min(1).max(30000).optional(),
  height: z.number().int().min(1).max(30000).optional(),
  lastModifiedIso: z.string().max(64).optional(),
  previewDataUrl: z
    .string()
    .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Invalid image data URL.")
    .max(1_600_000)
    .refine(validateImageDataUrlMagicBytes, {
      message: "Image content does not match declared JPEG, PNG, or WebP signature.",
    }),
  extractedMetadata: z
    .object({
      cameraMake: z.string().max(120).optional(),
      cameraModel: z.string().max(120).optional(),
      lensModel: z.string().max(160).optional(),
      software: z.string().max(200).optional(),
      dateTimeOriginal: z.string().max(80).optional(),
      exposureTime: z.string().max(40).optional(),
      fNumber: z.string().max(32).optional(),
      iso: z.number().int().optional(),
      focalLength: z.string().max(32).optional(),
      hasExif: z.boolean().optional(),
      hasXmp: z.boolean().optional(),
      hasC2pa: z.boolean().optional(),
      exifGps: z
        .object({
          lat: z.number().finite().min(-90).max(90),
          lng: z.number().finite().min(-180).max(180),
          altitudeMeters: z.number().finite().optional(),
        })
        .optional(),
      aiMetadataTags: z.array(z.string().max(120)).max(12).optional(),
    })
    .optional(),
});

const visionForensicSchema = z.object({
  verdict: z.enum(["AI_GENERATED", "LIKELY_REAL", "UNCERTAIN"]),
  confidence: z.number().min(0).max(100),
  detectedTool: z.string().max(100).optional().nullable(),
  signals: z.array(z.string().max(180)).min(1).max(4),
});

async function recordEvidenceAuditLog(params: {
  traceId: string;
  model: string | null;
  aiAnalysis: EvidenceAiAnalysis;
  hasExif: boolean;
  hasC2pa: boolean;
}): Promise<void> {
  try {
    const prisma = getPrisma();
    await prisma.aiAuditLog.create({
      data: {
        actor: "AI_SYSTEM",
        action: "EVIDENCE_FORENSIC_ANALYZED",
        model: params.model,
        confidence: Number((params.aiAnalysis.confidence / 100).toFixed(2)),
        reasoning: `Evidence image analysis verdict=${params.aiAnalysis.verdict} via method=${params.aiAnalysis.method}.`,
        traceId: params.traceId,
        metadataJson: {
          verdict: params.aiAnalysis.verdict,
          method: params.aiAnalysis.method,
          confidence: params.aiAnalysis.confidence,
          hasExif: params.hasExif,
          hasC2pa: params.hasC2pa,
        },
      },
    });
  } catch {
    // Do not fail evidence upload preview if audit log write experiences a transient DB error
  }
}

function verdictLabel(verdict: EvidenceAiVerdict): string {
  if (verdict === "AI_GENERATED") return "AI Generated Image";
  if (verdict === "LIKELY_REAL") return "Likely Authentic Photo";
  if (verdict === "NOT_APPLICABLE") return "Document";
  return "Unverified / Needs Review";
}

async function reverseGeocodeExifGps(lat: number, lng: number): Promise<string | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "NEXTCIV-CivicPlatform/1.0 (evidence-metadata)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        state_district?: string;
        state?: string;
        postcode?: string;
      };
    };
    const addr = data.address;
    if (addr) {
      const parts = Array.from(
        new Set(
          [
            addr.road,
            addr.neighbourhood || addr.suburb,
            addr.city || addr.town || addr.state_district,
            addr.state,
            addr.postcode,
          ]
            .map((s) => s?.trim())
            .filter(Boolean),
        ),
      );
      if (parts.length > 0) {
        return stripControlChars(parts.join(", ")).slice(0, 240);
      }
    }
    return data.display_name ? stripControlChars(data.display_name).trim().slice(0, 240) : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const ipLimited = checkRateLimit(request, "evidence-analyze-ip", 90, 60_000);
  if (ipLimited) return ipLimited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "evidence-analyze",
    30,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  const parsedBody = await safeParseJson(request, 2 * 1024 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const validated = analyzeRequestSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return secureJson(
      {
        error: "Invalid evidence analysis request.",
        details: validated.error.flatten().fieldErrors,
      },
      400,
    );
  }

  const { fileName, width, height, previewDataUrl, extractedMetadata } = validated.data;
  const meta = extractedMetadata ?? {};
  const strongMetaAiTags = (meta.aiMetadataTags ?? []).filter(
    (tag) => !tag.startsWith("Filename hint"),
  );
  const filenameHintTags = (meta.aiMetadataTags ?? []).filter((tag) =>
    tag.startsWith("Filename hint"),
  );
  const analyzedAtIso = new Date().toISOString();
  const traceId = crypto.randomUUID();

  // Start EXIF GPS reverse geocoding in parallel if coordinates exist
  const geocodePromise = meta.exifGps
    ? reverseGeocodeExifGps(meta.exifGps.lat, meta.exifGps.lng)
    : Promise.resolve(null);

  // 1. Deterministic metadata proof takes immediate priority
  if (strongMetaAiTags.length > 0) {
    const resolvedExifAddress = await geocodePromise;
    const signals = [
      `Embedded AI provenance metadata found: ${strongMetaAiTags.join(", ")}.`,
    ];
    if (meta.hasC2pa) {
      signals.push("C2PA Content Credentials header confirms generative/AI origin.");
    }
    if (meta.software) {
      signals.push(`Creator software tag: ${meta.software}.`);
    }

    const aiAnalysis: EvidenceAiAnalysis = {
      verdict: "AI_GENERATED",
      confidence: 98,
      label: "AI Generated Image",
      detectedTool: strongMetaAiTags[0],
      method: "metadata",
      signals,
      analyzedAtIso,
    };
    await recordEvidenceAuditLog({
      traceId,
      model: null,
      aiAnalysis,
      hasExif: Boolean(meta.hasExif),
      hasC2pa: Boolean(meta.hasC2pa),
    });
    return secureJson({ aiAnalysis, resolvedExifAddress }, 200);
  }

  // 2. Hybrid forensic vision check with Gemini
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  const modelName = process.env.GEMINI_MODEL?.trim();

  if (apiKey && modelName) {
    try {
      const google = createGoogleGenerativeAI({ apiKey });
      const metaContext = [
        `File name: ${fileName}`,
        width && height ? `Dimensions: ${width}x${height}px` : null,
        meta.cameraMake || meta.cameraModel
          ? `EXIF Camera: ${[meta.cameraMake, meta.cameraModel].filter(Boolean).join(" ")}`
          : "EXIF Camera: Not present (stripped or absent)",
        meta.lensModel ? `Lens: ${meta.lensModel}` : null,
        meta.exposureTime || meta.fNumber || meta.iso
          ? `Optics: ${[meta.fNumber, meta.exposureTime, meta.iso ? `ISO ${meta.iso}` : null, meta.focalLength].filter(Boolean).join(", ")}`
          : null,
        meta.software ? `EXIF/XMP Software: ${meta.software}` : null,
        meta.dateTimeOriginal ? `EXIF DateTimeOriginal: ${meta.dateTimeOriginal}` : null,
        meta.exifGps ? `EXIF GPS: ${meta.exifGps.lat}, ${meta.exifGps.lng}` : null,
        filenameHintTags.length > 0 ? `Filename clues: ${filenameHintTags.join(", ")}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      const [{ output }, resolvedExifAddress] = await Promise.all([
        generateText({
          model: google(modelName),
          maxOutputTokens: 512,
          maxRetries: 1,
          abortSignal: AbortSignal.timeout(20_000),
          output: Output.object({ schema: visionForensicSchema }),
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: `You are an image forensics analyst for a municipal civic grievance portal (NEXTCIV).
Analyze the attached image carefully to determine whether it is AI-GENERATED (e.g., Midjourney, DALL-E, ChatGPT image, Gemini/Imagen, Stable Diffusion, Flux, CGI/digital illustration) or a LIKELY_REAL real-world camera photograph.

Evaluate visual forensic cues strictly:
- Look for AI-generation artifacts: overly smooth/painterly textures, hyper-glossy HDR cinematic lighting, garbled or nonsensical text/signboards/license plates, warped cables/poles/hands/edges, unnatural symmetry, repetitive asphalt/garbage/water patterns, or stylized 3D/digital-art rendering.
- Look for real camera cues: natural sensor grain, authentic lens optics, consistent shadows, real legible street signage/details, natural imperfect framing, authentic smartphone EXIF if present.
- Remember: WhatsApp/social media photos often strip EXIF, so missing EXIF alone is NOT proof of AI — rely on visual inspection plus metadata clues.
- If the image clearly looks AI-generated or digitally synthesized, return verdict "AI_GENERATED" with confidence 70-96 and concise specific visual reasons.
- If it clearly looks like a genuine real-world camera photo, return "LIKELY_REAL" with confidence 65-95.
- Only return "UNCERTAIN" if it is genuinely ambiguous (e.g., blurry/tiny crop or meme/screenshot).

Extracted file metadata context:
${metaContext}`,
                },
                {
                  type: "image",
                  image: previewDataUrl,
                },
              ],
            },
          ],
        }),
        geocodePromise,
      ]);

      if (output) {
        const mergedSignals = [...output.signals];
        if (meta.cameraMake || meta.cameraModel) {
          mergedSignals.push(
            `EXIF Camera: ${[meta.cameraMake, meta.cameraModel].filter(Boolean).join(" ")}.`,
          );
        } else if (!meta.hasExif) {
          mergedSignals.push("No camera EXIF header present in original file.");
        }

        const aiAnalysis: EvidenceAiAnalysis = {
          verdict: output.verdict,
          confidence: Math.round(Math.max(10, Math.min(99, output.confidence))),
          label: verdictLabel(output.verdict),
          detectedTool:
            output.detectedTool?.trim() ||
            (output.verdict === "AI_GENERATED"
              ? "AI Image Generator (Visual Forensics)"
              : undefined),
          method: meta.hasExif || meta.hasXmp ? "hybrid" : "vision",
          signals: mergedSignals.slice(0, 4),
          analyzedAtIso,
        };
        await recordEvidenceAuditLog({
          traceId,
          model: modelName,
          aiAnalysis,
          hasExif: Boolean(meta.hasExif),
          hasC2pa: Boolean(meta.hasC2pa),
        });
        return secureJson({ aiAnalysis, resolvedExifAddress }, 200);
      }
    } catch (err) {
      console.warn(
        "[evidence/analyze] Vision fallback to metadata:",
        err instanceof Error ? err.message.slice(0, 140) : String(err),
      );
    }
  }

  const resolvedExifAddress = await geocodePromise;

  // 3. Deterministic fallback when Gemini Vision is unavailable
  const fallbackSignals: string[] = [];
  if (filenameHintTags.length > 0) {
    fallbackSignals.push(`${filenameHintTags[0]} detected in filename.`);
    const aiAnalysis: EvidenceAiAnalysis = {
      verdict: "AI_GENERATED",
      confidence: 74,
      label: "Likely AI Generated",
      detectedTool: filenameHintTags[0],
      method: "metadata",
      signals: fallbackSignals,
      analyzedAtIso,
    };
    await recordEvidenceAuditLog({
      traceId,
      model: null,
      aiAnalysis,
      hasExif: Boolean(meta.hasExif),
      hasC2pa: Boolean(meta.hasC2pa),
    });
    return secureJson({ aiAnalysis, resolvedExifAddress }, 200);
  }

  if (meta.cameraMake || meta.cameraModel) {
    fallbackSignals.push(
      `Camera EXIF verified: ${[meta.cameraMake, meta.cameraModel].filter(Boolean).join(" ")}.`,
    );
    if (meta.dateTimeOriginal) {
      fallbackSignals.push(`Captured on: ${meta.dateTimeOriginal}.`);
    }
    const aiAnalysis: EvidenceAiAnalysis = {
      verdict: "LIKELY_REAL",
      confidence: 76,
      label: "Camera EXIF Verified",
      method: "metadata",
      signals: fallbackSignals,
      analyzedAtIso,
    };
    await recordEvidenceAuditLog({
      traceId,
      model: null,
      aiAnalysis,
      hasExif: Boolean(meta.hasExif),
      hasC2pa: Boolean(meta.hasC2pa),
    });
    return secureJson({ aiAnalysis, resolvedExifAddress }, 200);
  }

  fallbackSignals.push("No camera EXIF found and visual forensic model was temporarily unavailable.");
  const aiAnalysis: EvidenceAiAnalysis = {
    verdict: "UNCERTAIN",
    confidence: 50,
    label: "Unverified / No EXIF",
    method: "metadata",
    signals: fallbackSignals,
    analyzedAtIso,
  };
  await recordEvidenceAuditLog({
    traceId,
    model: null,
    aiAnalysis,
    hasExif: Boolean(meta.hasExif),
    hasC2pa: Boolean(meta.hasC2pa),
  });
  return secureJson({ aiAnalysis, resolvedExifAddress }, 200);
}
