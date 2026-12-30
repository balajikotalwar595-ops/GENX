"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { INTAKE_LIMITS } from "@/backend/config/temporaryIntakePolicy";
import type { Locale } from "@/i18n/config";

export type VoiceRecorderStatus = "idle" | "recording" | "transcribing";

export type VoiceErrorCode =
  | "unsupported"
  | "insecure_context"
  | "permission_denied"
  | "no_mic"
  | "too_large"
  | "empty_transcript"
  | "rate_limited"
  | "stt_unavailable";

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

function extensionForMime(mime: string): string {
  if (mime.includes("mp4")) return ".mp4";
  if (mime.includes("ogg")) return ".ogg";
  if (mime.includes("wav")) return ".wav";
  return ".webm";
}

function isLocalOrSecureContext(): boolean {
  if (typeof window === "undefined") return true;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export function useVoiceRecorder(onTranscript: (text: string) => void) {
  const [status, setStatus] = useState<VoiceRecorderStatus>("idle");
  const [secondsElapsed, setSecondsElapsed] = useState<number>(0);
  const [errorCode, setErrorCode] = useState<VoiceErrorCode | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const cleanupTracks = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      abortRef.current?.abort();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore stop errors
        }
      }
      cleanupTracks();
    };
  }, [cleanupTracks]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        cleanupTracks();
        setStatus("idle");
      }
    }
  }, [cleanupTracks]);

  const startRecording = useCallback(
    async (locale: Locale) => {
      if (status !== "idle") return;
      setErrorCode(null);

      if (!isLocalOrSecureContext()) {
        setErrorCode("insecure_context");
        return;
      }

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setErrorCode("unsupported");
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (err instanceof DOMException && err.name === "NotFoundError") {
          setErrorCode("no_mic");
        } else {
          setErrorCode("permission_denied");
        }
        return;
      }

      const mimeType = pickRecorderMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        setErrorCode("unsupported");
        return;
      }

      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelledRef.current = false;
      startedAtRef.current = Date.now();
      setSecondsElapsed(0);
      setStatus("recording");

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const durationSec = Math.max(0, (Date.now() - startedAtRef.current) / 1000);
        const actualMime = recorder.mimeType || mimeType || "audio/webm";
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];
        cleanupTracks();

        if (cancelledRef.current || recordedChunks.length === 0) {
          setStatus("idle");
          setSecondsElapsed(0);
          return;
        }

        const blob = new Blob(recordedChunks, { type: actualMime });
        if (blob.size > INTAKE_LIMITS.maxAudioBytes) {
          setErrorCode("too_large");
          setStatus("idle");
          setSecondsElapsed(0);
          return;
        }

        setStatus("transcribing");
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const form = new FormData();
          const ext = extensionForMime(actualMime);
          form.append("file", blob, `voice-intake${ext}`);
          form.append("language", locale);
          form.append("durationSec", durationSec.toFixed(1));

          const response = await fetch("/api/intake/stt", {
            method: "POST",
            body: form,
            signal: controller.signal,
          });

          if (response.status === 429) {
            setErrorCode("rate_limited");
            return;
          }
          if (response.status === 413) {
            setErrorCode("too_large");
            return;
          }
          if (!response.ok) {
            setErrorCode("stt_unavailable");
            return;
          }

          const payload = (await response.json()) as { text?: unknown };
          const text = typeof payload.text === "string" ? payload.text.trim() : "";
          if (!text) {
            setErrorCode("empty_transcript");
            return;
          }
          onTranscriptRef.current(text);
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setErrorCode("stt_unavailable");
        } finally {
          setStatus("idle");
          setSecondsElapsed(0);
        }
      };

      recorder.start(250);
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSecondsElapsed(elapsed);
        if (elapsed >= INTAKE_LIMITS.maxAudioSeconds) {
          stopRecording();
        }
      }, 250);
    },
    [cleanupTracks, status, stopRecording],
  );

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    abortRef.current?.abort();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    cleanupTracks();
    setStatus("idle");
    setSecondsElapsed(0);
  }, [cleanupTracks]);

  const clearError = useCallback(() => {
    setErrorCode(null);
  }, []);

  return {
    status,
    secondsElapsed,
    errorCode,
    startRecording,
    stopRecording,
    cancelRecording,
    clearError,
  };
}
