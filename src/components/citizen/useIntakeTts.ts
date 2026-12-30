"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { INTAKE_LIMITS } from "@/backend/config/temporaryIntakePolicy";
import type { Locale } from "@/i18n/config";

const MUTE_STORAGE_KEY = "nextciv-tts-muted";

function localeToBcp47(locale: Locale): string {
  if (locale === "hi") return "hi-IN";
  if (locale === "mr") return "mr-IN";
  return "en-IN";
}

function pickBrowserVoice(locale: Locale): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  const target = localeToBcp47(locale).toLowerCase();
  const langPrefix = locale.toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase() === target) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ??
    null
  );
}

export function useIntakeTts() {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [usedFallback, setUsedFallback] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MUTE_STORAGE_KEY);
      if (saved === "1") setMuted(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }

    setPlayingId(null);
    setLoadingId(null);
  }, []);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const speakWithBrowserFallback = useCallback((id: string, text: string, locale: Locale) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setPlayingId(null);
      setLoadingId(null);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = localeToBcp47(locale);
      const voice = pickBrowserVoice(locale);
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        setLoadingId(null);
        setPlayingId(id);
        setUsedFallback(true);
      };
      utterance.onend = () => {
        setPlayingId(null);
        setLoadingId(null);
      };
      utterance.onerror = () => {
        setPlayingId(null);
        setLoadingId(null);
      };
      setLoadingId(null);
      setPlayingId(id);
      setUsedFallback(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setPlayingId(null);
      setLoadingId(null);
    }
  }, []);

  const play = useCallback(
    async (id: string, rawText: string, locale: Locale, options?: { manual?: boolean }) => {
      const manual = options?.manual ?? false;
      if (!manual && muted) return;

      // Pressing play on the currently playing message toggles stop.
      if (manual && (playingId === id || loadingId === id)) {
        stop();
        return;
      }

      const clipped = rawText.trim().slice(0, INTAKE_LIMITS.maxTtsChars);
      if (!clipped) return;

      stop();
      setUsedFallback(false);
      setLoadingId(id);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch("/api/intake/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ locale, text: clipped }),
        });

        if (!response.ok || !(response.headers.get("content-type") ?? "").includes("audio/")) {
          if (controller.signal.aborted) return;
          speakWithBrowserFallback(id, clipped, locale);
          return;
        }

        const blob = await response.blob();
        if (controller.signal.aborted || blob.size === 0) {
          if (!controller.signal.aborted) speakWithBrowserFallback(id, clipped, locale);
          return;
        }

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          stop();
        };
        audio.onerror = () => {
          if (!controller.signal.aborted) {
            speakWithBrowserFallback(id, clipped, locale);
          }
        };

        await audio.play();
        if (!controller.signal.aborted) {
          setLoadingId(null);
          setPlayingId(id);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        speakWithBrowserFallback(id, clipped, locale);
      }
    },
    [loadingId, muted, playingId, speakWithBrowserFallback, stop],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) stop();
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [stop]);

  return {
    playingId,
    loadingId,
    muted,
    usedFallback,
    play,
    stop,
    toggleMute,
  };
}
