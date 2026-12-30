import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { requireAuth } from "@/backend/auth/firebaseAuth";
import { EDGE_TTS_VOICES, INTAKE_LIMITS } from "@/backend/config/temporaryIntakePolicy";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import { checkRateLimit, getClientIp } from "@/backend/security/rateLimit";
import { intakeTtsRequestSchema } from "@/backend/validators/intake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function synthesizeWithEdge(voice: string, safeText: string): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 15000,
    synthesisTimeoutMs: 20000,
    enableLogger: false,
  });

  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(safeText);

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      if (Buffer.isBuffer(chunk)) chunks.push(chunk);
      else if (chunk instanceof Uint8Array) chunks.push(Buffer.from(chunk));
    }

    const audio = Buffer.concat(chunks);
    if (audio.length === 0) {
      throw new Error("Empty audio buffer");
    }
    return audio;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

export async function POST(request: Request): Promise<Response> {
  const ipRate = checkRateLimit("intake-tts-ip", getClientIp(request), {
    maxRequests: 120,
  });
  if (!ipRate.allowed) {
    return Response.json(
      {
        errorCode: "rate_limited",
        fallbackToBrowser: true,
        message: "Too many audio requests. Falling back to browser speech.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(ipRate.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit("intake-tts", `uid:${auth.user.uid}`, {
    maxRequests: INTAKE_LIMITS.rateLimitTtsMaxRequests,
  });

  if (!rate.allowed) {
    return Response.json(
      {
        errorCode: "rate_limited",
        fallbackToBrowser: true,
        message: "Too many audio requests. Falling back to browser speech.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": "0",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return Response.json(
      { errorCode: "invalid_request", fallbackToBrowser: true, message: "Invalid request body." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > 4096) {
    return Response.json(
      { errorCode: "invalid_request", fallbackToBrowser: true, message: "Text payload too large." },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return Response.json(
      { errorCode: "invalid_request", fallbackToBrowser: true, message: "Invalid JSON payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const validated = intakeTtsRequestSchema.safeParse(parsedJson);
  if (!validated.success) {
    return Response.json(
      { errorCode: "invalid_request", fallbackToBrowser: true, message: "Invalid TTS input." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { locale, text } = validated.data;
  // Strictly derive voice from locale allowlist and redact PII (including Devanagari digits/names) before Edge TTS.
  const voice = EDGE_TTS_VOICES[locale];
  const safeText = escapeXml(redactPiiForLlm(text.trim()));

  // Retry once on transient Edge TTS WebSocket connection timeouts.
  let lastErrorName = "UnknownError";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const audio = await synthesizeWithEdge(voice, safeText);
      return new Response(new Uint8Array(audio), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "X-TTS-Voice": voice,
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": String(rate.remaining),
        },
      });
    } catch (err) {
      lastErrorName = err instanceof Error ? err.name : "Error";
      console.error(
        `[intake/tts] attempt ${attempt} failed for voice=${voice}:`,
        err instanceof Error ? err.message : lastErrorName,
      );
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
  }

  return Response.json(
    {
      errorCode: "tts_unavailable",
      errorType: lastErrorName,
      fallbackToBrowser: true,
      message: "Neural voice service unavailable. Falling back to browser speech.",
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
