import { requireAuth } from "@/backend/auth/firebaseAuth";
import {
  DEFAULT_WHISPER_BASE_URL,
  DEFAULT_WHISPER_MODEL,
  INTAKE_LIMITS,
} from "@/backend/config/temporaryIntakePolicy";
import { checkRateLimit, getClientIp } from "@/backend/security/rateLimit";
import {
  ALLOWED_AUDIO_EXTENSIONS,
  ALLOWED_AUDIO_MIME_TYPES,
  intakeLocaleSchema,
} from "@/backend/validators/intake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx < 0) return ".webm";
  return fileName.slice(idx).toLowerCase();
}

export async function POST(request: Request): Promise<Response> {
  const ipRate = checkRateLimit("intake-stt-ip", getClientIp(request), {
    maxRequests: 90,
  });
  if (!ipRate.allowed) {
    return Response.json(
      {
        errorCode: "rate_limited",
        message: "Too many voice transcription requests. Please wait or type your message.",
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

  const rate = checkRateLimit("intake-stt", `uid:${auth.user.uid}`, {
    maxRequests: INTAKE_LIMITS.rateLimitSttMaxRequests,
  });

  if (!rate.allowed) {
    return Response.json(
      {
        errorCode: "rate_limited",
        message: "Too many voice transcription requests. Please wait or type your message.",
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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { errorCode: "invalid_request", message: "Invalid multipart form data." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const audioEntry = formData.get("file");
  if (!(audioEntry instanceof File)) {
    return Response.json(
      { errorCode: "invalid_request", message: "Audio file is required." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (audioEntry.size === 0) {
    return Response.json(
      { errorCode: "invalid_request", message: "Audio file is empty." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (audioEntry.size > INTAKE_LIMITS.maxAudioBytes) {
    return Response.json(
      { errorCode: "audio_too_large", message: "Audio file exceeds the 5 MB limit." },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  const durationRaw = formData.get("durationSec");
  if (typeof durationRaw === "string" && durationRaw.trim()) {
    const durationNum = Number(durationRaw);
    if (!Number.isFinite(durationNum) || durationNum < 0 || durationNum > INTAKE_LIMITS.maxAudioSeconds + 5) {
      return Response.json(
        { errorCode: "audio_too_long", message: "Audio clip exceeds the 60-second limit." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const mimeBase = (audioEntry.type || "").split(";")[0].trim().toLowerCase();
  if (mimeBase && !ALLOWED_AUDIO_MIME_TYPES.has(mimeBase)) {
    return Response.json(
      { errorCode: "unsupported_audio_type", message: "Unsupported audio format." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const ext = extractExtension(audioEntry.name || "recording.webm");
  if (!ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
    return Response.json(
      { errorCode: "unsupported_audio_type", message: "Unsupported audio file extension." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const localeRaw = formData.get("language");
  const localeParsed = intakeLocaleSchema.safeParse(
    typeof localeRaw === "string" ? localeRaw.trim().toLowerCase() : "en",
  );
  if (!localeParsed.success) {
    return Response.json(
      { errorCode: "invalid_request", message: "Unsupported language. Allowed: en, hi, mr." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const baseUrl = (process.env.WHISPER_BASE_URL?.trim() || DEFAULT_WHISPER_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const modelName = process.env.WHISPER_MODEL?.trim() || DEFAULT_WHISPER_MODEL;
  const apiKey = process.env.WHISPER_API_KEY?.trim() || "";

  const upstreamForm = new FormData();
  upstreamForm.append("file", audioEntry, audioEntry.name || `recording${ext}`);
  upstreamForm.append("model", modelName);
  upstreamForm.append("language", localeParsed.data);
  upstreamForm.append("task", "transcribe");
  upstreamForm.append("response_format", "json");

  const headers: Record<string, string> = {};
  // WHISPER_API_KEY is optional (local faster-whisper server runs without an API key).
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  try {
    const upstreamRes = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: "POST",
      headers,
      body: upstreamForm,
      signal: AbortSignal.timeout(45_000),
    });

    if (!upstreamRes.ok) {
      return Response.json(
        {
          errorCode: "stt_unavailable",
          message: "Speech-to-text service returned an error. Please type your message instead.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const payload = (await upstreamRes.json()) as {
      text?: unknown;
      language?: unknown;
      duration?: unknown;
    };
    const transcript = typeof payload.text === "string" ? payload.text.trim() : "";

    return Response.json(
      {
        text: transcript.slice(0, INTAKE_LIMITS.maxMessageChars),
        language: typeof payload.language === "string" ? payload.language : localeParsed.data,
        duration: typeof payload.duration === "number" ? payload.duration : null,
        authTodo: false,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": String(rate.remaining),
        },
      },
    );
  } catch (err) {
    const causeCode =
      err instanceof Error && err.cause && typeof err.cause === "object" && "code" in err.cause
        ? String((err.cause as { code?: unknown }).code ?? "")
        : "";
    const isUnreachable =
      causeCode === "ECONNREFUSED" ||
      causeCode === "ENOTFOUND" ||
      (err instanceof Error && /fetch failed|econnrefused/i.test(err.message));

    console.error(
      `[intake/stt] upstream error (${isUnreachable ? "server_off" : "request_failed"}):`,
      err instanceof Error ? err.message : "UnknownError",
    );

    return Response.json(
      {
        errorCode: isUnreachable ? "stt_server_off" : "stt_unavailable",
        message: isUnreachable
          ? "Local Whisper STT server is off (127.0.0.1:8001). Start stt-server or type your message."
          : "Speech-to-text request failed. Please try again or type your message.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
