import type { GoogleEmbeddingModelOptions } from "@ai-sdk/google";

export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-2";
export const EMBEDDING_DIMENSIONS = 768;

export function getEmbeddingModelId(): string {
  const configured = process.env.GEMINI_EMBEDDING_MODEL?.trim();
  return configured || DEFAULT_EMBEDDING_MODEL;
}

/**
 * Builds provider options for @ai-sdk/google embedding calls.
 * - gemini-embedding-2 drops taskType and auto-normalizes truncated 768-dim vectors.
 * - gemini-embedding-001 uses taskType and requires manual L2 normalization below 3072 dims.
 */
export function buildGoogleEmbeddingOptions(
  modelId: string,
  role: "document" | "query",
): GoogleEmbeddingModelOptions {
  const opts: GoogleEmbeddingModelOptions = {
    outputDimensionality: EMBEDDING_DIMENSIONS,
  };
  if (modelId === "gemini-embedding-001") {
    opts.taskType = role === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";
  }
  return opts;
}

export function l2Normalize(vector: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vector.length; i += 1) {
    sumSq += vector[i] * vector[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    throw new Error("Embedding vector has zero or non-finite L2 norm.");
  }
  if (Math.abs(norm - 1) < 1e-4) {
    return vector;
  }
  return vector.map((v) => v / norm);
}

/**
 * Validates exact dimensionality and finite numeric entries, then formats a
 * pgvector literal string safe to pass as a parameterized `$1::vector` value.
 */
export function toPgVectorLiteral(vector: number[]): string {
  if (!Array.isArray(vector) || vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Expected ${EMBEDDING_DIMENSIONS}-dimensional embedding, received ${Array.isArray(vector) ? vector.length : typeof vector}.`,
    );
  }
  for (let i = 0; i < vector.length; i += 1) {
    if (typeof vector[i] !== "number" || !Number.isFinite(vector[i])) {
      throw new Error(`Embedding contains non-finite value at index ${i}.`);
    }
  }
  const normalized = l2Normalize(vector);
  return `[${normalized.join(",")}]`;
}
