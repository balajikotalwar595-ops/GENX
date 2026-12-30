import dotenv from "dotenv";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embedMany } from "ai";
import pg from "pg";

// Load .env.local first (Next.js convention), then .env as fallback; never print values.
dotenv.config({ path: ".env.local", override: false, quiet: true });
dotenv.config({ path: ".env", override: false, quiet: true });

const DEFAULT_MODEL = "gemini-embedding-2";
const DIMENSIONS = 768;
const MAX_GOOGLE_BATCH = 100;

function parseArgs(argv) {
  const args = {
    limit: null,
    batchSize: 25,
    delayMs: 250,
    maxRetries: 5,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === "--limit" && argv[i + 1]) {
      args.limit = Number(argv[++i]);
    } else if (tok === "--batch-size" && argv[i + 1]) {
      args.batchSize = Number(argv[++i]);
    } else if (tok === "--delay-ms" && argv[i + 1]) {
      args.delayMs = Number(argv[++i]);
    } else if (tok === "--max-retries" && argv[i + 1]) {
      args.maxRetries = Number(argv[++i]);
    } else if (tok === "--dry-run") {
      args.dryRun = true;
    } else {
      throw new Error(`Unknown or incomplete argument: ${tok}`);
    }
  }

  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit <= 0)) {
    throw new Error("--limit must be a positive integer.");
  }
  if (!Number.isInteger(args.batchSize) || args.batchSize <= 0 || args.batchSize > MAX_GOOGLE_BATCH) {
    throw new Error(`--batch-size must be between 1 and ${MAX_GOOGLE_BATCH}.`);
  }
  if (!Number.isInteger(args.delayMs) || args.delayMs < 0) {
    throw new Error("--delay-ms must be a non-negative integer.");
  }
  if (!Number.isInteger(args.maxRetries) || args.maxRetries < 0) {
    throw new Error("--max-retries must be a non-negative integer.");
  }
  return args;
}

function buildDocumentText(row) {
  return [
    `Category: ${row.category} (${row.categoryId}) - ${row.subcategory}`,
    `Department: ${row.departmentId}`,
    `Area: ${row.broadLocationTaluka}, ${row.broadLocationLocality}`,
    `Complaint: ${row.complaintText}`,
  ].join("\n");
}

function l2Normalize(vec) {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    throw new Error("Embedding vector has zero or non-finite norm.");
  }
  if (Math.abs(norm - 1) < 1e-4) {
    return vec;
  }
  return vec.map((v) => v / norm);
}

function toVectorLiteral(vec) {
  if (!Array.isArray(vec) || vec.length !== DIMENSIONS) {
    throw new Error(`Expected ${DIMENSIONS} dims, got ${Array.isArray(vec) ? vec.length : typeof vec}`);
  }
  for (let i = 0; i < vec.length; i += 1) {
    if (typeof vec[i] !== "number" || !Number.isFinite(vec[i])) {
      throw new Error(`Non-finite embedding value at index ${i}`);
    }
  }
  return `[${l2Normalize(vec).join(",")}]`;
}

function isRetryableError(err) {
  if (!err || typeof err !== "object") return false;
  const status = Number(err.statusCode ?? err.status ?? 0);
  if (status === 429 || (status >= 500 && status <= 599)) return true;
  const msg = String(err.message ?? "");
  if (/\b(429|500|502|503|504|rate\s*limit|quota|resource_exhausted|econnreset|etimedout|fetch failed|overloaded)\b/i.test(msg)) {
    return true;
  }
  return err.cause ? isRetryableError(err.cause) : false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(err) {
  if (!err || typeof err !== "object") return null;
  const msg = String(err.message ?? "");
  const match = /retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i.exec(msg);
  if (match) {
    const sec = Number(match[1]);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(Math.ceil(sec * 1000) + 1500, 90_000);
    }
  }
  return err.cause ? parseRetryAfterMs(err.cause) : null;
}

async function embedBatchWithRetry({ model, modelId, values, maxRetries }) {
  const providerOptions = {
    google: {
      outputDimensionality: DIMENSIONS,
      ...(modelId === "gemini-embedding-001" ? { taskType: "RETRIEVAL_DOCUMENT" } : {}),
    },
  };

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const result = await embedMany({
        model,
        values,
        providerOptions,
        maxRetries: 0, // we manage backoff explicitly so rate-limit retries log cleanly
      });
      return result.embeddings;
    } catch (err) {
      if (!isRetryableError(err) || attempt === maxRetries) {
        throw err;
      }
      const hintedMs = parseRetryAfterMs(err);
      const baseMs = 2000 * Math.pow(2, attempt);
      const jitterMs = Math.floor(Math.random() * 500);
      const waitMs = hintedMs ?? Math.min(baseMs + jitterMs, 65_000);
      console.warn(
        `[embed] Retryable error on attempt ${attempt + 1}/${maxRetries + 1} (${String(err?.statusCode ?? "net")}); waiting ${waitMs}ms...`,
      );
      await sleep(waitMs);
    }
  }
  throw new Error("Exhausted retries.");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const dbUrl = process.env.DATABASE_URL;
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  const modelId = process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_MODEL;

  if (!dbUrl) throw new Error("DATABASE_URL is not set.");
  if (!opts.dryRun && !apiKey) throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not set.");

  const pool = new pg.Pool({ connectionString: dbUrl, max: 3, connectionTimeoutMillis: 10_000 });
  try {
    const beforeRes = await pool.query(
      'SELECT COUNT(*)::int AS total, COUNT("embedding")::int AS embedded FROM "GrievanceHistory"',
    );
    const before = beforeRes.rows[0];

    const pendingParams = [];
    let limitClause = "";
    if (opts.limit !== null) {
      pendingParams.push(opts.limit);
      limitClause = `LIMIT $1`;
    }

    const pendingRes = await pool.query(
      `
      SELECT
        "grievanceId",
        "categoryId",
        "category",
        "subcategory",
        "departmentId",
        "broadLocationTaluka",
        "broadLocationLocality",
        "complaintText"
      FROM "GrievanceHistory"
      WHERE "embedding" IS NULL
      ORDER BY "grievanceId" ASC
      ${limitClause}
      `,
      pendingParams,
    );

    const rows = pendingRes.rows;
    console.log(
      JSON.stringify({
        phase: "start",
        model: modelId,
        dimensions: DIMENSIONS,
        totalRows: before.total,
        alreadyEmbedded: before.embedded,
        selectedToEmbed: rows.length,
        batchSize: opts.batchSize,
        dryRun: opts.dryRun,
      }),
    );

    if (opts.dryRun || rows.length === 0) {
      return;
    }

    const google = createGoogleGenerativeAI({ apiKey });
    const model = google.embedding(modelId);

    let embeddedThisRun = 0;
    let batchesDone = 0;
    const totalBatches = Math.ceil(rows.length / opts.batchSize);

    for (let offset = 0; offset < rows.length; offset += opts.batchSize) {
      const batch = rows.slice(offset, offset + opts.batchSize);
      const values = batch.map(buildDocumentText);
      const vectors = await embedBatchWithRetry({
        model,
        modelId,
        values,
        maxRetries: opts.maxRetries,
      });

      if (vectors.length !== batch.length) {
        throw new Error(`Batch length mismatch: expected ${batch.length}, got ${vectors.length}`);
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (let i = 0; i < batch.length; i += 1) {
          const lit = toVectorLiteral(vectors[i]);
          const upd = await client.query(
            'UPDATE "GrievanceHistory" SET "embedding" = $1::vector WHERE "grievanceId" = $2 AND "embedding" IS NULL',
            [lit, batch[i].grievanceId],
          );
          embeddedThisRun += upd.rowCount ?? 0;
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      batchesDone += 1;
      console.log(
        `[embed] Batch ${batchesDone}/${totalBatches} committed (${embeddedThisRun}/${rows.length} rows this run)`,
      );

      if (offset + opts.batchSize < rows.length && opts.delayMs > 0) {
        await sleep(opts.delayMs);
      }
    }

    const afterRes = await pool.query(
      'SELECT COUNT(*)::int AS total, COUNT("embedding")::int AS embedded FROM "GrievanceHistory"',
    );
    const after = afterRes.rows[0];
    console.log(
      JSON.stringify(
        {
          phase: "done",
          model: modelId,
          dimensions: DIMENSIONS,
          embeddedThisRun,
          totalRows: after.total,
          totalEmbedded: after.embedded,
          remainingNull: after.total - after.embedded,
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(`[embed] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
