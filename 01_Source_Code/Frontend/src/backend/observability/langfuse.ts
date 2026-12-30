import crypto from "node:crypto";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";

export type LangfuseObservationType =
  | "generation"
  | "span"
  | "event"
  | "agent"
  | "tool"
  | "retriever"
  | "embedding"
  | "guardrail";

export interface LangfuseSpanInput {
  traceId: string;
  name: string;
  type: LangfuseObservationType;
  startTimeMs: number;
  endTimeMs?: number;
  model?: string | null;
  input?: unknown;
  output?: unknown;
  sensitive?: boolean;
  level?: "DEFAULT" | "WARNING" | "ERROR";
  metadata?: Record<string, string | number | boolean | null | undefined>;
}

interface LangfuseConfig {
  baseUrl: string;
  publicKey: string;
  secretKey: string;
  projectId: string | null;
}

function getLangfuseConfig(): LangfuseConfig | null {
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const secretKey = process.env.LANGFUSE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  const projectId = process.env.LANGFUSE_PROJECT_ID?.trim() || null;
  if (!publicKey && !projectId) return null;
  const rawBase = (
    process.env.LANGFUSE_BASE_URL?.trim() ||
    process.env.LANGFUSE_HOST?.trim() ||
    "https://cloud.langfuse.com"
  ).replace(/\/+$/, "");
  return {
    baseUrl: rawBase,
    publicKey: publicKey ?? "",
    secretKey,
    projectId,
  };
}

export function isLangfuseConfigured(): boolean {
  return getLangfuseConfig() !== null;
}

/** Converts a UUID or arbitrary string to a deterministic 32-char lowercase hex OTel trace ID. */
export function toOtelTraceId(traceId: string): string {
  const stripped = traceId.replace(/[^a-fA-F0-9]/g, "").toLowerCase();
  if (stripped.length === 32) return stripped;
  return crypto.createHash("sha256").update(traceId).digest("hex").slice(0, 32);
}

function randomSpanId(): string {
  return crypto.randomBytes(8).toString("hex");
}

function msToUnixNano(ms: number): string {
  const safeMs = Math.max(0, Math.trunc(ms));
  return safeMs === 0 ? "0" : `${safeMs}000000`;
}

/**
 * Redacts PII/coordinates from any value before exporting telemetry.
 * Sensitive cases are replaced outright so protected content never leaves NEXTCIV.
 */
export function sanitizeForTrace(value: unknown, sensitive = false, depth = 0): unknown {
  if (sensitive) return "[Withheld — sensitive/protected case]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactPiiForLlm(value).slice(0, 1200);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= 4) return "[Truncated]";
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeForTrace(item, false, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 25)) {
      if (/(api[-_]?key|secret|token|password|authorization|email|phone|uid|lat|lng|coord)/i.test(k)) {
        out[k] = "[Redacted]";
      } else {
        out[k] = sanitizeForTrace(v, false, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 200);
}

function attrString(key: string, value: string) {
  return { key, value: { stringValue: value } };
}

function attrBool(key: string, value: boolean) {
  return { key, value: { boolValue: value } };
}

function attrDouble(key: string, value: number) {
  return { key, value: { doubleValue: value } };
}

export function buildOtlpPayload(span: LangfuseSpanInput) {
  const endMs = span.endTimeMs ?? Date.now();
  const safeInput =
    span.input !== undefined ? sanitizeForTrace(span.input, Boolean(span.sensitive)) : undefined;
  const safeOutput =
    span.output !== undefined ? sanitizeForTrace(span.output, Boolean(span.sensitive)) : undefined;

  const attributes: Array<Record<string, unknown>> = [
    attrString("langfuse.observation.type", span.type),
    attrString("nextciv.trace_id", span.traceId),
  ];

  if (span.model) {
    attributes.push(attrString("gen_ai.system", "google"));
    attributes.push(attrString("gen_ai.request.model", span.model));
  }
  if (span.level && span.level !== "DEFAULT") {
    attributes.push(attrString("langfuse.observation.level", span.level));
  }
  if (safeInput !== undefined) {
    attributes.push(attrString("langfuse.observation.input", JSON.stringify(safeInput)));
  }
  if (safeOutput !== undefined) {
    attributes.push(attrString("langfuse.observation.output", JSON.stringify(safeOutput)));
  }
  if (span.sensitive) {
    attributes.push(attrBool("nextciv.sensitive_withheld", true));
  }
  if (span.metadata) {
    for (const [k, v] of Object.entries(span.metadata)) {
      if (v === undefined || v === null) continue;
      if (typeof v === "boolean") attributes.push(attrBool(`langfuse.observation.metadata.${k}`, v));
      else if (typeof v === "number" && Number.isFinite(v)) {
        attributes.push(attrDouble(`langfuse.observation.metadata.${k}`, v));
      } else {
        attributes.push(
          attrString(
            `langfuse.observation.metadata.${k}`,
            redactPiiForLlm(String(v)).slice(0, 300),
          ),
        );
      }
    }
  }

  return {
    resourceSpans: [
      {
        resource: {
          attributes: [
            attrString("service.name", "nextciv"),
            attrString("service.version", "1.0.0"),
          ],
        },
        scopeSpans: [
          {
            scope: { name: "nextciv.observability" },
            spans: [
              {
                traceId: toOtelTraceId(span.traceId),
                spanId: randomSpanId(),
                name: span.name,
                kind: 1,
                startTimeUnixNano: msToUnixNano(span.startTimeMs),
                endTimeUnixNano: msToUnixNano(endMs),
                attributes,
                status: {
                  code: span.level === "ERROR" ? 2 : 1,
                },
              },
            ],
          },
        ],
      },
    ],
  };
}

export function getLangfuseTraceUrl(traceId: string): string | null {
  const cfg = getLangfuseConfig();
  if (!cfg || !cfg.projectId) return null;
  return `${cfg.baseUrl}/project/${encodeURIComponent(cfg.projectId)}/traces/${toOtelTraceId(traceId)}`;
}

/**
 * Exports a single redacted OTLP/JSON span to Langfuse (`/api/public/otel/v1/traces`).
 * Safely no-ops when Langfuse env keys are not configured and never throws into callers.
 */
export async function emitLangfuseSpan(span: LangfuseSpanInput): Promise<{ sent: boolean; status?: number }> {
  const cfg = getLangfuseConfig();
  if (!cfg) {
    return { sent: false };
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (cfg.projectId) {
    headers.Authorization = `Bearer ${cfg.secretKey}`;
    headers["langfuse-project-id"] = cfg.projectId;
    headers["x-langfuse-ingestion-version"] = "4";
  } else {
    const basic = Buffer.from(`${cfg.publicKey}:${cfg.secretKey}`, "utf8").toString("base64");
    headers.Authorization = `Basic ${basic}`;
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/api/public/otel/v1/traces`, {
      method: "POST",
      headers,
      body: JSON.stringify(buildOtlpPayload(span)),
      signal: AbortSignal.timeout(3000),
    });
    return { sent: res.ok, status: res.status };
  } catch {
    return { sent: false };
  }
}
