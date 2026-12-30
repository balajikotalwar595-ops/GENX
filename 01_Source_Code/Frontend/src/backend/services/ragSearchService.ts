import crypto from "node:crypto";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embed } from "ai";
import { getPgPool } from "@/backend/database/prisma";
import { emitLangfuseSpan } from "@/backend/observability/langfuse";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import {
  buildGoogleEmbeddingOptions,
  getEmbeddingModelId,
  toPgVectorLiteral,
} from "@/backend/services/ragEmbedding";

export interface SimilarGrievanceInput {
  query: string;
  limit?: number;
  categoryId?: string;
  taluka?: string;
  resolvedOnly?: boolean;
}

export interface SimilarGrievanceMatch {
  grievanceId: string;
  cosineDistance: number;
  similarityScore: number;
  categoryId: string;
  category: string;
  subcategory: string;
  departmentId: string;
  broadLocationTaluka: string;
  broadLocationLocality: string | null;
  submissionDate: string;
  resolutionDate: string | null;
  status: string;
  complaintText: string;
  resolutionText: string | null;
  citizenFeedback: string | null;
  priority: string;
  slaDays: number;
  resolutionActor: string | null;
  aiAutoClosed: boolean;
  sensitive: boolean;
  identityHiding: boolean;
  masked: boolean;
  requiresHumanReview: boolean;
}

export interface SimilarGrievanceResult {
  model: string;
  dimensions: number;
  count: number;
  matches: SimilarGrievanceMatch[];
}

interface RawMatchRow {
  grievanceId: string;
  complaintText: string;
  categoryId: string;
  category: string;
  subcategory: string;
  departmentId: string;
  broadLocationTaluka: string;
  broadLocationLocality: string;
  submissionDate: string;
  resolutionDate: string | null;
  status: string;
  resolutionText: string | null;
  citizenFeedback: string;
  priority: string;
  slaDays: number;
  sensitive: boolean;
  identityHiding: boolean;
  resolutionActor: string;
  aiAutoClosed: boolean;
  cosineDistance: number;
}

export interface SimilarGrievanceByVectorOptions {
  limit?: number;
  categoryId?: string;
  taluka?: string;
  resolvedOnly?: boolean;
  modelId?: string;
}

export async function findSimilarGrievancesByVector(
  embedding: number[],
  options: SimilarGrievanceByVectorOptions = {},
): Promise<SimilarGrievanceResult> {
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 5), 1), 20);
  const modelId = options.modelId ?? getEmbeddingModelId();
  const vectorLiteral = toPgVectorLiteral(embedding);

  const conditions: string[] = ['"embedding" IS NOT NULL'];
  const params: unknown[] = [vectorLiteral];

  if (options.categoryId?.trim()) {
    params.push(options.categoryId.trim());
    conditions.push(`"categoryId" = $${params.length}`);
  }
  if (options.taluka?.trim()) {
    params.push(options.taluka.trim());
    conditions.push(`LOWER("broadLocationTaluka") = LOWER($${params.length})`);
  }
  if (options.resolvedOnly) {
    conditions.push(`"status" IN ('Resolved', 'Closed')`);
  }

  params.push(limit);
  const limitParam = `$${params.length}`;

  const sql = `
    SELECT
      "grievanceId",
      "complaintText",
      "categoryId",
      "category",
      "subcategory",
      "departmentId",
      "broadLocationTaluka",
      "broadLocationLocality",
      "submissionDate"::text AS "submissionDate",
      "resolutionDate"::text AS "resolutionDate",
      "status",
      "resolutionText",
      "citizenFeedback",
      "priority",
      "slaDays",
      "sensitive",
      "identityHiding",
      "resolutionActor",
      "aiAutoClosed",
      ("embedding" <=> $1::vector)::float8 AS "cosineDistance"
    FROM "GrievanceHistory"
    WHERE ${conditions.join(" AND ")}
    ORDER BY "embedding" <=> $1::vector ASC
    LIMIT ${limitParam}
  `;

  const pool = getPgPool();
  const res = await pool.query<RawMatchRow>(sql, params);

  const matches: SimilarGrievanceMatch[] = res.rows.map((row) => {
    const distance = Number(row.cosineDistance);
    const similarity = Math.max(-1, Math.min(1, 1 - distance));
    const isProtected = Boolean(row.sensitive || row.identityHiding);

    if (isProtected) {
      return {
        grievanceId: row.grievanceId,
        cosineDistance: Number(distance.toFixed(6)),
        similarityScore: Number(similarity.toFixed(4)),
        categoryId: row.categoryId,
        category: row.category,
        subcategory: row.subcategory,
        departmentId: row.departmentId,
        broadLocationTaluka: row.broadLocationTaluka,
        broadLocationLocality: "[Masked]",
        submissionDate: row.submissionDate,
        resolutionDate: row.resolutionDate,
        status: row.status,
        complaintText: "[Sensitive case — content masked; human review required]",
        resolutionText: row.resolutionText
          ? "[Sensitive case — resolution masked; authorized officer review required]"
          : null,
        citizenFeedback: "[Masked]",
        priority: row.priority,
        slaDays: row.slaDays,
        resolutionActor: null,
        aiAutoClosed: false,
        sensitive: row.sensitive,
        identityHiding: row.identityHiding,
        masked: true,
        requiresHumanReview: true,
      };
    }

    return {
      grievanceId: row.grievanceId,
      cosineDistance: Number(distance.toFixed(6)),
      similarityScore: Number(similarity.toFixed(4)),
      categoryId: row.categoryId,
      category: row.category,
      subcategory: row.subcategory,
      departmentId: row.departmentId,
      broadLocationTaluka: row.broadLocationTaluka,
      broadLocationLocality: row.broadLocationLocality,
      submissionDate: row.submissionDate,
      resolutionDate: row.resolutionDate,
      status: row.status,
      complaintText: redactPiiForLlm(row.complaintText),
      resolutionText: row.resolutionText ? redactPiiForLlm(row.resolutionText) : null,
      citizenFeedback: row.citizenFeedback,
      priority: row.priority,
      slaDays: row.slaDays,
      resolutionActor: row.resolutionActor,
      aiAutoClosed: row.aiAutoClosed,
      sensitive: false,
      identityHiding: false,
      masked: false,
      requiresHumanReview: false,
    };
  });

  return {
    model: modelId,
    dimensions: embedding.length,
    count: matches.length,
    matches,
  };
}

export async function findSimilarGrievances(
  input: SimilarGrievanceInput,
): Promise<SimilarGrievanceResult> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }

  const sanitizedQuery = redactPiiForLlm(input.query).trim();
  if (!sanitizedQuery) {
    throw new Error("EMPTY_QUERY_AFTER_REDACTION");
  }

  const modelId = getEmbeddingModelId();
  const startTimeMs = Date.now();
  const google = createGoogleGenerativeAI({ apiKey });
  const { embedding } = await embed({
    model: google.embedding(modelId),
    value: sanitizedQuery,
    providerOptions: {
      google: buildGoogleEmbeddingOptions(modelId, "query"),
    },
    abortSignal: AbortSignal.timeout(20_000),
  });

  const res = await findSimilarGrievancesByVector(embedding, {
    limit: input.limit,
    categoryId: input.categoryId,
    taluka: input.taluka,
    resolvedOnly: input.resolvedOnly,
    modelId,
  });

  void emitLangfuseSpan({
    traceId: crypto.randomUUID(),
    name: "rag.similar_search",
    type: "retriever",
    startTimeMs,
    endTimeMs: Date.now(),
    model: modelId,
    input: { query: sanitizedQuery, limit: input.limit ?? 5 },
    output: {
      count: res.count,
      matches: res.matches.map((m) => ({
        grievanceId: m.grievanceId,
        categoryId: m.categoryId,
        score: m.similarityScore,
        masked: m.masked,
      })),
    },
    metadata: { dimensions: res.dimensions, count: res.count },
  });

  return res;
}
