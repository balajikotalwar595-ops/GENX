"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  LoaderCircle,
  RotateCw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";

interface AiMessageActionsProps {
  text: string;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  usedFallback?: boolean;
  feedback?: "like" | "dislike" | null;
  canRegenerate?: boolean;
  disabled?: boolean;
  onPlayToggle: () => void;
  onFeedback?: (next: "like" | "dislike" | null) => void;
  onRegenerate?: () => void;
}

/**
 * Compact ChatGPT-style action row under assistant replies.
 * Like/dislike feedback is kept strictly in local React state.
 */
export default function AiMessageActions({
  text,
  isPlaying,
  isLoadingAudio,
  usedFallback = false,
  feedback = null,
  canRegenerate = false,
  disabled = false,
  onPlayToggle,
  onFeedback,
  onRegenerate,
}: AiMessageActionsProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be blocked in non-HTTPS contexts.
    }
  };

  const btnClass =
    "inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-elevated hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-0.5 pl-1">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={copied ? t("aiIntake.copiedLabel") : t("aiIntake.copyAria")}
        title={copied ? t("aiIntake.copiedLabel") : t("aiIntake.copyAria")}
        className={cn(btnClass, copied && "text-accent-text")}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        onClick={onPlayToggle}
        aria-label={isPlaying || isLoadingAudio ? t("aiIntake.ttsStopAria") : t("aiIntake.ttsPlayAria")}
        title={isPlaying || isLoadingAudio ? t("aiIntake.ttsStopAria") : t("aiIntake.ttsPlayAria")}
        className={cn(btnClass, isPlaying && "text-danger-text")}
      >
        {isLoadingAudio ? (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : isPlaying ? (
          <Square className="h-3 w-3 fill-current" aria-hidden="true" />
        ) : (
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {onFeedback && (
        <>
          <button
            type="button"
            onClick={() => onFeedback(feedback === "like" ? null : "like")}
            aria-label={t("aiIntake.likeAria")}
            aria-pressed={feedback === "like"}
            title={t("aiIntake.likeAria")}
            className={cn(btnClass, feedback === "like" && "bg-accent-soft text-accent-text")}
          >
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onFeedback(feedback === "dislike" ? null : "dislike")}
            aria-label={t("aiIntake.dislikeAria")}
            aria-pressed={feedback === "dislike"}
            title={t("aiIntake.dislikeAria")}
            className={cn(btnClass, feedback === "dislike" && "bg-danger-soft text-danger-text")}
          >
            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </>
      )}

      {canRegenerate && onRegenerate && (
        <button
          type="button"
          disabled={disabled}
          onClick={onRegenerate}
          aria-label={t("aiIntake.regenerateAria")}
          title={t("aiIntake.regenerateAria")}
          className={btnClass}
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}

      {isPlaying && usedFallback && (
        <span className="ml-1.5 text-[10px] text-fg-muted">{t("aiIntake.ttsBrowserFallback")}</span>
      )}
    </div>
  );
}
