"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { INTAKE_LIMITS } from "@/backend/config/temporaryIntakePolicy";
import type { Locale } from "@/i18n/config";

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

/**
 * Manual play/stop TTS hook (no autoplay).
 * Calls server Edge neural TTS first, and falls back to browser speechSynthesis
 * when the route returns an error, times out, or audio playback is blocked.
 */
export function useIntakeTts() {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState<boolean>(false);
  const [failedId, setFailedId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeIdRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    activeIdRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;

    if (audioRef.current) {
      const audio = audioRef.current;
      // Detach handlers BEFORE clearing src so Chromium never fires a spurious onerror.
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      audio.pause();
      audio.src = "";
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
      setFailedId(id);
      return;
    }

    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      if (synth.paused) synth.resume();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = localeToBcp47(locale);
      const voice = pickBrowserVoice(locale);
      if (voice) utterance.voice = voice;

      utterance.onstart = () => {
        if (activeIdRef.current !== id) return;
        setLoadingId(null);
        setPlayingId(id);
        setUsedFallback(true);
      };
      utterance.onend = () => {
        if (activeIdRef.current !== id) return;
        activeIdRef.current = null;
        setPlayingId(null);
        setLoadingId(null);
      };
      utterance.onerror = () => {
        if (activeIdRef.current !== id) return;
        activeIdRef.current = null;
        setPlayingId(null);
        setLoadingId(null);
        setFailedId(id);
      };

      setLoadingId(null);
      setPlayingId(id);
      setUsedFallback(true);
      synth.speak(utterance);
    } catch {
      activeIdRef.current = null;
      setPlayingId(null);
      setLoadingId(null);
      setFailedId(id);
    }
  }, []);

  const play = useCallback(
    async (id: string, rawText: string, locale: Locale) => {
      // Pressing play on the currently playing/loading message toggles stop.
      if (activeIdRef.current === id) {
        stop();
        return;
      }

      const clipped = rawText.trim().slice(0, INTAKE_LIMITS.maxTtsChars);
      if (!clipped) return;

      stop();
      activeIdRef.current = id;
      setUsedFallback(false);
      setFailedId(null);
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

        if (controller.signal.aborted || activeIdRef.current !== id) return;

        if (!response.ok || !(response.headers.get("content-type") ?? "").includes("audio/")) {
          speakWithBrowserFallback(id, clipped, locale);
          return;
        }

        const blob = await response.blob();
        if (controller.signal.aborted || activeIdRef.current !== id) return;

        if (blob.size === 0) {
          speakWithBrowserFallback(id, clipped, locale);
          return;
        }

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          if (activeIdRef.current === id) stop();
        };
        audio.onerror = () => {
          if (controller.signal.aborted || activeIdRef.current !== id) return;
          // Clean up failed HTMLAudio element before falling back to browser speech.
          audio.onended = null;
          audio.onerror = null;
          if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
          }
          audioRef.current = null;
          speakWithBrowserFallback(id, clipped, locale);
        };

        await audio.play();
        if (!controller.signal.aborted && activeIdRef.current === id) {
          setLoadingId(null);
          setPlayingId(id);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (activeIdRef.current !== id) return;
        speakWithBrowserFallback(id, clipped, locale);
      }
    },
    [speakWithBrowserFallback, stop],
  );

  return {
    playingId,
    loadingId,
    usedFallback,
    failedId,
    play,
    stop,
  };
}
