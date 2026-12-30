"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  Check,
  History,
  LoaderCircle,
  Lock,
  Mic,
  Pencil,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import AiMessageActions from "@/components/citizen/AiMessageActions";
import { useIntakeTts } from "@/components/citizen/useIntakeTts";
import { useVoiceRecorder } from "@/components/citizen/useVoiceRecorder";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";
import type {
  OfficerChatMessage,
  OfficerPendingAction,
  OfficerToolResultCard,
} from "@/backend/validators/officerAssistant";
import type { StoredOfficerChatSessionSummary } from "@/backend/services/officerChatSessionService";

interface CaseOption {
  id: string;
  title: string;
  status: string;
}

type StreamEvent =
  | { type: "meta"; traceId: string; withheldSensitive: boolean; model: string | null }
  | { type: "text_delta"; delta: string }
  | { type: "tool_result"; card: OfficerToolResultCard }
  | { type: "action_request"; action: OfficerPendingAction }
  | {
      type: "done";
      reply: string;
      citedIds: string[];
      toolCalls: OfficerToolResultCard[];
      pendingActions: OfficerPendingAction[];
      withheldSensitive: boolean;
      model: string | null;
      traceId: string;
    }
  | { type: "error"; errorCode?: string; error: string };

function createLocalId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function voiceErrorKey(code: string): string {
  switch (code) {
    case "unsupported":
      return "aiIntake.sttErrUnsupported";
    case "insecure_context":
      return "aiIntake.sttErrInsecureContext";
    case "permission_denied":
      return "aiIntake.sttErrPermissionDenied";
    case "no_mic":
      return "aiIntake.sttErrNoMic";
    case "too_large":
      return "aiIntake.sttErrTooLarge";
    case "empty_transcript":
      return "aiIntake.sttErrEmpty";
    case "rate_limited":
      return "aiIntake.sttErrRateLimited";
    case "stt_server_off":
      return "aiIntake.sttErrServerOff";
    default:
      return "aiIntake.sttErrUnavailable";
  }
}

function formatRelativeTime(iso: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return t("officerAssistant.relJustNow");
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t("officerAssistant.relMinutes", { n: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return t("officerAssistant.relHours", { n: diffHr });
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return t("officerAssistant.relDays", { n: diffDay });
  return iso.slice(0, 10);
}

export default function OfficerAssistantView({
  cases,
  initialCaseId,
}: {
  cases: CaseOption[];
  initialCaseId?: string;
}) {
  const { t, locale } = useI18n();
  const [selectedCaseId, setSelectedCaseId] = useState<string>(initialCaseId ?? "");
  const [sessionId, setSessionId] = useState<string>(() => createLocalId("offchat"));
  const [sessionTitle, setSessionTitle] = useState<string>("");
  const [sessions, setSessions] = useState<StoredOfficerChatSessionSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState<boolean>(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<StoredOfficerChatSessionSummary | null>(null);

  const [messages, setMessages] = useState<OfficerChatMessage[]>([]);
  const [input, setInput] = useState<string>("");
  const [transcriptNotice, setTranscriptNotice] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [streamingText, setStreamingText] = useState<string>("");
  const [streamingTools, setStreamingTools] = useState<OfficerToolResultCard[]>([]);
  const [streamingActions, setStreamingActions] = useState<OfficerPendingAction[]>([]);
  const [streamingSensitive, setStreamingSensitive] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");
  const [confirmingActionId, setConfirmingActionId] = useState<string | null>(null);
  const [currentTraceId, setCurrentTraceId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const tts = useIntakeTts();
  const voice = useVoiceRecorder((transcript) => {
    setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
    setTranscriptNotice(true);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  });

  const resizeComposer = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, []);

  useEffect(() => {
    resizeComposer();
  }, [input, resizeComposer]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streamingText, streamingTools, busy]);

  const loadSessions = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch("/api/officer/assistant/sessions", { cache: "no-store" });
      if (!res.ok) {
        setHistoryError(t("officerAssistant.historyUnavailable"));
        return;
      }
      const data = (await res.json()) as { sessions?: StoredOfficerChatSessionSummary[] };
      setSessions(data.sessions ?? []);
    } catch {
      setHistoryError(t("officerAssistant.historyUnavailable"));
    } finally {
      setHistoryLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const persistSession = useCallback(
    async (
      id: string,
      nextMessages: OfficerChatMessage[],
      nextCaseId: string,
      explicitTitle?: string,
    ) => {
      if (nextMessages.length === 0) return;
      const firstUser = nextMessages.find((m) => m.role === "user");
      const title =
        explicitTitle?.trim() ||
        sessionTitle.trim() ||
        (firstUser ? firstUser.content.trim().slice(0, 64) : t("officerAssistant.newChatTitle"));

      try {
        const res = await fetch("/api/officer/assistant/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            title: title || t("officerAssistant.newChatTitle"),
            activeCaseId: nextCaseId || null,
            messages: nextMessages,
          }),
        });
        if (res.ok) {
          if (!sessionTitle && title) setSessionTitle(title);
          void loadSessions();
        }
      } catch {
        // Non-blocking error handling
      }
    },
    [loadSessions, sessionTitle, t],
  );

  const handleOpenSession = async (summary: StoredOfficerChatSessionSummary) => {
    if (busy) abortRef.current?.abort();
    tts.stop();
    setError(null);
    try {
      const res = await fetch(
        `/api/officer/assistant/sessions/${encodeURIComponent(summary.id)}`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        setError(t("officerAssistant.historyLoadErr"));
        return;
      }
      const data = (await res.json()) as {
        session?: {
          id: string;
          title: string;
          activeCaseId: string | null;
          messages: OfficerChatMessage[];
        };
      };
      if (data.session) {
        setSessionId(data.session.id);
        setSessionTitle(data.session.title);
        setSelectedCaseId(data.session.activeCaseId ?? "");
        setMessages(data.session.messages ?? []);
        setHistoryDrawerOpen(false);
      }
    } catch {
      setError(t("officerAssistant.historyLoadErr"));
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    tts.stop();
    setSessionId(createLocalId("offchat"));
    setSessionTitle("");
    setMessages([]);
    setInput("");
    setError(null);
    setStreamingText("");
    setStreamingTools([]);
    setStreamingActions([]);
    setStreamingSensitive(false);
    setEditingMessageId(null);
    setHistoryDrawerOpen(false);
  };

  const handleRenameSubmit = async (id: string) => {
    const clean = renameDraft.trim();
    if (!clean) {
      setRenamingId(null);
      return;
    }
    try {
      const res = await fetch(`/api/officer/assistant/sessions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: clean }),
      });
      if (res.ok) {
        if (id === sessionId) setSessionTitle(clean);
        await loadSessions();
      }
    } finally {
      setRenamingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    try {
      const res = await fetch(
        `/api/officer/assistant/sessions/${encodeURIComponent(targetId)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        if (targetId === sessionId) handleNewChat();
        await loadSessions();
      } else {
        setError(t("officerAssistant.historyDeleteErr"));
      }
    } catch {
      setError(t("officerAssistant.historyDeleteErr"));
    }
  };

  const runTurn = useCallback(
    async (
      mode: "summarize" | "chat",
      baseMessages: OfficerChatMessage[],
      question?: string,
    ) => {
      if (busy) return;
      tts.stop();
      setBusy(true);
      setError(null);
      setStreamingText("");
      setStreamingTools([]);
      setStreamingActions([]);
      setStreamingSensitive(false);

      const userContent =
        mode === "summarize"
          ? `${t("officerAssistant.summarizeBtn")}${selectedCaseId ? ` (${selectedCaseId})` : ""}`
          : (question ?? "").trim();

      const userMsg: OfficerChatMessage = {
        id: createLocalId("u"),
        role: "user",
        content: userContent,
        createdAt: new Date().toISOString(),
      };
      const optimistic = [...baseMessages, userMsg];
      setMessages(optimistic);
      if (mode === "chat") {
        setInput("");
        setTranscriptNotice(false);
      }

      const controller = new AbortController();
      abortRef.current = controller;

      let accumulatedText = "";
      let collectedTools: OfficerToolResultCard[] = [];
      let collectedActions: OfficerPendingAction[] = [];
      let withheld = false;
      let citedIds: string[] = [];

      try {
        const res = await fetch("/api/officer/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            mode,
            locale,
            stream: true,
            complaintId: selectedCaseId || undefined,
            question: mode === "chat" ? userContent : undefined,
            history: baseMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          }),
        });

        const contentType = res.headers.get("content-type") ?? "";
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setError(errData.error ?? t("officerAssistant.errorFallback"));
          return;
        }

        if (!contentType.includes("application/x-ndjson") || !res.body) {
          const data = (await res.json()) as {
            reply?: string;
            citedIds?: string[];
            toolCalls?: OfficerToolResultCard[];
            pendingActions?: OfficerPendingAction[];
            withheldSensitive?: boolean;
            traceId?: string;
          };
          accumulatedText = data.reply ?? "";
          collectedTools = data.toolCalls ?? [];
          collectedActions = data.pendingActions ?? [];
          withheld = Boolean(data.withheldSensitive);
          citedIds = data.citedIds ?? [];
          if (data.traceId) setCurrentTraceId(data.traceId);
        } else {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              let ev: StreamEvent;
              try {
                ev = JSON.parse(trimmed) as StreamEvent;
              } catch {
                continue;
              }

              if (ev.type === "meta") {
                setCurrentTraceId(ev.traceId);
                withheld = ev.withheldSensitive;
                setStreamingSensitive(ev.withheldSensitive);
              } else if (ev.type === "text_delta") {
                accumulatedText += ev.delta;
                setStreamingText(accumulatedText);
              } else if (ev.type === "tool_result") {
                collectedTools = [...collectedTools, ev.card];
                setStreamingTools(collectedTools);
              } else if (ev.type === "action_request") {
                collectedActions = [...collectedActions, ev.action];
                setStreamingActions(collectedActions);
              } else if (ev.type === "done") {
                accumulatedText = ev.reply || accumulatedText;
                citedIds = ev.citedIds ?? [];
                collectedTools = ev.toolCalls ?? collectedTools;
                collectedActions = ev.pendingActions ?? collectedActions;
                withheld = ev.withheldSensitive;
                setCurrentTraceId(ev.traceId);
              } else if (ev.type === "error") {
                setError(ev.error || t("officerAssistant.errorFallback"));
                return;
              }
            }
          }
        }

        if (accumulatedText.trim() || collectedTools.length > 0 || collectedActions.length > 0) {
          const assistantMsg: OfficerChatMessage = {
            id: createLocalId("a"),
            role: "assistant",
            content: accumulatedText.trim(),
            citedIds,
            withheldSensitive: withheld,
            toolCalls: collectedTools,
            pendingActions: collectedActions,
            feedback: null,
            createdAt: new Date().toISOString(),
          };
          const finalMessages = [...optimistic, assistantMsg];
          setMessages(finalMessages);
          void persistSession(sessionId, finalMessages, selectedCaseId);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          if (accumulatedText.trim()) {
            const partialMsg: OfficerChatMessage = {
              id: createLocalId("a"),
              role: "assistant",
              content: accumulatedText.trim(),
              citedIds,
              withheldSensitive: withheld,
              toolCalls: collectedTools,
              pendingActions: collectedActions,
              createdAt: new Date().toISOString(),
            };
            const nextMsgs = [...optimistic, partialMsg];
            setMessages(nextMsgs);
            void persistSession(sessionId, nextMsgs, selectedCaseId);
          }
          return;
        }
        setError(t("officerAssistant.errorFallback"));
      } finally {
        abortRef.current = null;
        setBusy(false);
        setStreamingText("");
        setStreamingTools([]);
        setStreamingActions([]);
        setStreamingSensitive(false);
      }
    },
    [busy, locale, persistSession, selectedCaseId, sessionId, t, tts],
  );

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || busy) return;
    void runTurn("chat", messages, input.trim());
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleFeedback = (msgId: string, next: "like" | "dislike" | null) => {
    const updated = messages.map((m) => (m.id === msgId ? { ...m, feedback: next } : m));
    setMessages(updated);
    if (next) {
      setFeedbackToast(t("officerAssistant.feedbackThanks"));
      window.setTimeout(() => setFeedbackToast(null), 2200);
    }
    void persistSession(sessionId, updated, selectedCaseId);
  };

  const handleRegenerate = (assistantIndex: number) => {
    if (busy) return;
    const prevUserIndex = [...messages.slice(0, assistantIndex)]
      .map((m, idx) => ({ m, idx }))
      .reverse()
      .find((entry) => entry.m.role === "user")?.idx;
    if (prevUserIndex === undefined) return;
    const prompt = messages[prevUserIndex].content;
    const prior = messages.slice(0, prevUserIndex);
    void runTurn("chat", prior, prompt);
  };

  const handleSaveEditAndRerun = (msgId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed || busy) return;
    const idx = messages.findIndex((m) => m.id === msgId);
    if (idx < 0) return;
    const prior = messages.slice(0, idx);
    setEditingMessageId(null);
    setEditDraft("");
    void runTurn("chat", prior, trimmed);
  };

  const handleConfirmAction = async (
    msgId: string,
    action: OfficerPendingAction,
    decision: "confirm" | "cancel",
  ) => {
    if (decision === "cancel") {
      const updated = messages.map((m) =>
        m.id === msgId
          ? {
              ...m,
              pendingActions: (m.pendingActions ?? []).map((a) =>
                a.actionId === action.actionId ? { ...a, status: "cancelled" as const } : a,
              ),
            }
          : m,
      );
      setMessages(updated);
      void persistSession(sessionId, updated, selectedCaseId);
      return;
    }

    setConfirmingActionId(action.actionId);
    setError(null);
    try {
      const res = await fetch("/api/officer/assistant/confirm-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toolName: action.toolName,
          args: action.args,
          traceId: currentTraceId ?? undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        allowed?: boolean;
        summary?: string;
        error?: string;
      };
      const nextStatus: OfficerPendingAction["status"] = !res.ok
        ? "failed"
        : data.allowed === false
          ? "blocked"
          : "executed";
      const summary = data.summary || data.error || t("officerAssistant.actionFailed");
      const updated = messages.map((m) =>
        m.id === msgId
          ? {
              ...m,
              pendingActions: (m.pendingActions ?? []).map((a) =>
                a.actionId === action.actionId
                  ? { ...a, status: nextStatus, resultSummary: summary }
                  : a,
              ),
            }
          : m,
      );
      setMessages(updated);
      void persistSession(sessionId, updated, selectedCaseId);
    } catch {
      setError(t("officerAssistant.actionFailed"));
    } finally {
      setConfirmingActionId(null);
    }
  };

  const renderHistoryContent = () => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3.5">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fg-secondary">
          <History className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
          {t("officerAssistant.historyTitle")}
        </span>
        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-subtle bg-surface-elevated px-2.5 text-xs font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-subtle"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("officerAssistant.newChatBtn")}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {historyLoading ? (
          <div className="flex items-center gap-2 p-2 text-xs text-fg-muted">
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {t("common.loading")}
          </div>
        ) : historyError ? (
          <p className="rounded-lg bg-warning-soft p-2.5 text-xs text-warning-text">
            {historyError}
          </p>
        ) : sessions.length === 0 ? (
          <p className="p-2 text-xs text-fg-muted">{t("officerAssistant.historyEmpty")}</p>
        ) : (
          <ul className="space-y-1">
            {sessions.map((s) => {
              const active = s.id === sessionId;
              const isRenaming = renamingId === s.id;
              return (
                <li
                  key={s.id}
                  className={cn(
                    "group rounded-xl border px-2.5 py-2 transition-colors",
                    active
                      ? "border-accent-ring bg-accent-soft"
                      : "border-transparent hover:border-border-subtle hover:bg-surface-elevated",
                  )}
                >
                  {isRenaming ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleRenameSubmit(s.id);
                          if (e.key === "Escape") setRenamingId(null);
                        }}
                        autoFocus
                        maxLength={120}
                        className="h-7 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-xs text-fg focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameSubmit(s.id)}
                        aria-label={t("officerAssistant.saveRenameAria")}
                        className="rounded p-1 text-accent-text hover:bg-surface"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        aria-label={t("common.cancel")}
                        className="rounded p-1 text-fg-muted hover:bg-surface"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOpenSession(s)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-medium text-fg">{s.title}</p>
                        <p className="mt-0.5 text-[11px] text-fg-muted">
                          {formatRelativeTime(s.updatedAt, t)}
                        </p>
                      </button>
                      {/* Always visible on mobile/touch; reveal on hover/focus on desktop */}
                      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(s.id);
                            setRenameDraft(s.title);
                          }}
                          aria-label={t("officerAssistant.renameAria")}
                          className="rounded p-1 text-fg-muted hover:bg-surface hover:text-fg"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={t("officerAssistant.deleteAria")}
                          className="rounded p-1 text-fg-muted hover:bg-danger-soft hover:text-danger-text"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  const renderToolCards = (cards: OfficerToolResultCard[]) => {
    if (cards.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-2">
        {cards.map((card, idx) => (
          <div
            key={`${card.toolName}-${idx}`}
            className={cn(
              "max-w-md rounded-xl border px-3 py-2 text-xs",
              card.masked
                ? "border-warning-ring bg-warning-soft text-warning-text"
                : card.allowed
                  ? "border-border-subtle bg-surface text-fg-secondary"
                  : "border-danger-ring bg-danger-soft text-danger-text",
            )}
          >
            <div className="flex items-center gap-1.5 font-mono font-semibold">
              <Wrench className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{card.toolName}</span>
              {card.masked && (
                <span className="rounded bg-surface/80 px-1.5 py-0.5 font-sans text-[10px]">
                  {t("officerOps.intelMaskedBadge")}
                </span>
              )}
            </div>
            <p className="mt-1 font-sans leading-relaxed">{card.summary}</p>
          </div>
        ))}
      </div>
    );
  };

  const renderActionCards = (msgId: string, actions: OfficerPendingAction[]) => {
    if (actions.length === 0) return null;
    return (
      <div className="space-y-2">
        {actions.map((action) => {
          const isPending = action.status === "pending";
          const isBusy = confirmingActionId === action.actionId;
          return (
            <div
              key={action.actionId}
              className="max-w-md rounded-xl border border-info-ring bg-info-soft p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-info-text">{action.toolName}</span>
                <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase text-fg-secondary">
                  {t(`officerAssistant.actionStatus_${action.status}`)}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-fg">{action.label}</p>
              {action.sensitive && (
                <p className="mt-1 flex items-center gap-1 text-danger-text">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {t("officerAssistant.sensitiveActionNotice")}
                </p>
              )}
              {action.resultSummary && (
                <p className="mt-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-fg-secondary">
                  {action.resultSummary}
                </p>
              )}
              {isPending && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void handleConfirmAction(msgId, action, "confirm")}
                  >
                    {isBusy ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {t("officerAssistant.confirmActionBtn")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void handleConfirmAction(msgId, action, "cancel")}
                  >
                    {t("common.cancel")}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const canSend = input.trim().length > 0 && !busy && voice.status !== "transcribing";

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-app-bg">
      {/* Desktop persistent left history column */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border-subtle bg-surface lg:flex xl:w-72">
        {renderHistoryContent()}
      </aside>

      {/* Mobile history slide-over drawer */}
      {historyDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setHistoryDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[86vw] flex-col bg-surface shadow-elevated">
            <div className="flex h-12 shrink-0 items-center justify-end border-b border-border-subtle px-3">
              <button
                type="button"
                onClick={() => setHistoryDrawerOpen(false)}
                aria-label={t("common.close")}
                className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-elevated hover:text-fg"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{renderHistoryContent()}</div>
          </div>
        </div>
      )}

      {/* Middle chat column: slim top bar + scrollable messages + pinned bottom composer */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-app-bg">
        {/* Slim Active Case + Summarize bar (with History trigger on mobile) */}
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface/90 px-3 sm:px-4">
          <button
            type="button"
            onClick={() => setHistoryDrawerOpen(true)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-2.5 text-xs font-medium text-fg-secondary hover:border-border-strong hover:text-fg lg:hidden"
            aria-label={t("officerAssistant.historyTitle")}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t("officerAssistant.historyTitle")}</span>
          </button>

          <label htmlFor="assistant-case" className="sr-only">
            {t("officerAssistant.caseLabel")}
          </label>
          <select
            id="assistant-case"
            value={selectedCaseId}
            onChange={(e) => setSelectedCaseId(e.target.value)}
            className="h-8 min-w-0 flex-1 rounded-lg border border-border-subtle bg-surface-elevated px-2.5 text-xs text-fg focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:max-w-md sm:text-sm"
          >
            <option value="">{t("officerAssistant.noCaseSelected")}</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} — {c.title} ({c.status})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busy || !selectedCaseId}
            onClick={() => void runTurn("summarize", messages)}
            aria-label={t("officerAssistant.summarizeBtn")}
            title={t("officerAssistant.summarizeBtn")}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-surface-elevated disabled:text-fg-muted disabled:ring-1 disabled:ring-border-subtle"
          >
            {busy ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{t("officerAssistant.summarizeBtn")}</span>
          </button>
        </div>

        {/* Scrollable message list */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
          <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-5">
            {messages.length === 0 && !busy ? (
              <div className="my-auto flex flex-col items-center justify-center px-2 py-8 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-info-soft text-info-text">
                  <Bot className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-3 font-serif text-lg font-semibold text-fg">
                  {t("officerAssistant.emptyTitle")}
                </h2>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-fg-muted sm:text-sm">
                  {t("officerAssistant.emptyShortDesc")}
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col",
                    msg.role === "user" ? "items-end" : "items-start",
                  )}
                >
                  {msg.role === "user" ? (
                    editingMessageId === msg.id ? (
                      <div className="w-full max-w-[88%] space-y-2 rounded-2xl border border-brand-500 bg-surface p-3 shadow-sm">
                        <textarea
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          rows={3}
                          className="w-full resize-none rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm text-fg focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditingMessageId(null)}
                          >
                            {t("common.cancel")}
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={!editDraft.trim() || busy}
                            onClick={() => handleSaveEditAndRerun(msg.id)}
                          >
                            {t("officerAssistant.saveAndRerunBtn")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="group flex max-w-[88%] items-start gap-1.5 sm:max-w-[80%]">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingMessageId(msg.id);
                            setEditDraft(msg.content);
                          }}
                          aria-label={t("officerAssistant.editMessageAria")}
                          title={t("officerAssistant.editMessageAria")}
                          className="mt-2 rounded-lg p-1.5 text-fg-muted opacity-100 transition-opacity hover:bg-surface hover:text-fg focus-visible:opacity-100 disabled:hidden lg:opacity-0 lg:group-hover:opacity-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <div className="rounded-2xl border border-border-subtle bg-surface px-4 py-2.5 text-sm text-fg shadow-xs">
                          {msg.content}
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="w-full space-y-2.5">
                      {msg.withheldSensitive && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-danger-ring bg-danger-soft px-3 py-1 text-xs font-semibold text-danger-text">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("officerOps.intelProtectedBadge")}
                        </span>
                      )}

                      {msg.toolCalls && renderToolCards(msg.toolCalls)}

                      {msg.content && (
                        <p className="whitespace-pre-line font-serif text-base leading-relaxed text-fg">
                          {msg.content}
                        </p>
                      )}

                      {msg.citedIds && msg.citedIds.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          <span className="font-semibold text-fg-muted">
                            {t("officerOps.aiCitationsLabel")}:
                          </span>
                          {msg.citedIds.map((cid) => (
                            <span
                              key={cid}
                              className="rounded-md border border-info-ring bg-info-soft px-2 py-0.5 font-mono font-semibold text-info-text"
                            >
                              {cid}
                            </span>
                          ))}
                        </div>
                      )}

                      {msg.pendingActions && renderActionCards(msg.id, msg.pendingActions)}

                      <AiMessageActions
                        text={msg.content}
                        isPlaying={tts.playingId === msg.id}
                        isLoadingAudio={tts.loadingId === msg.id}
                        usedFallback={tts.usedFallback}
                        feedback={msg.feedback ?? null}
                        canRegenerate={true}
                        disabled={busy}
                        onPlayToggle={() => void tts.play(msg.id, msg.content, locale)}
                        onFeedback={(next) => handleFeedback(msg.id, next)}
                        onRegenerate={() => handleRegenerate(idx)}
                      />
                    </div>
                  )}
                </div>
              ))
            )}

            {busy && (
              <div className="w-full space-y-2.5">
                {streamingSensitive && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-danger-ring bg-danger-soft px-3 py-1 text-xs font-semibold text-danger-text">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("officerOps.intelProtectedBadge")}
                  </span>
                )}
                {renderToolCards(streamingTools)}
                {streamingText ? (
                  <p className="whitespace-pre-line font-serif text-base leading-relaxed text-fg">
                    {streamingText}
                  </p>
                ) : (
                  <div
                    className="flex items-center gap-1.5 py-1"
                    aria-label={t("officerAssistant.thinking")}
                  >
                    <span className="h-2 w-2 animate-bounce rounded-full bg-info-solid [animation-delay:-0.2s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-info-solid [animation-delay:-0.1s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-info-solid" />
                  </div>
                )}
                {renderActionCards("streaming", streamingActions)}
              </div>
            )}

            {feedbackToast && (
              <p className="inline-flex w-fit rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text">
                {feedbackToast}
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-ring bg-danger-soft px-4 py-3 text-sm text-danger-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Fixed bottom single rounded composer box */}
        <div className="shrink-0 bg-app-bg px-3 pb-3 pt-2 sm:px-6 sm:pb-4">
          <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
            {transcriptNotice && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-info-soft px-3 py-1.5 text-xs text-info-text">
                <span>{t("aiIntake.transcriptNotice")}</span>
                <button
                  type="button"
                  onClick={() => setTranscriptNotice(false)}
                  aria-label={t("aiIntake.transcriptDismissAria")}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {voice.errorCode && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-warning-soft px-3 py-1.5 text-xs text-warning-text">
                <span>{t(voiceErrorKey(voice.errorCode))}</span>
                <button type="button" onClick={voice.clearError} aria-label={t("common.close")}>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2 rounded-3xl border border-border-subtle bg-surface px-3.5 py-2 shadow-card transition-colors focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
              {voice.status === "recording" ? (
                <div className="flex h-9 flex-1 items-center gap-2">
                  <div className="flex flex-1 items-center gap-0.5 overflow-hidden">
                    {voice.levels.map((lvl, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full bg-brand-600 transition-all duration-75"
                        style={{ height: `${Math.round(lvl * 24)}px` }}
                      />
                    ))}
                  </div>
                  <span className="shrink-0 font-mono text-xs text-fg-muted">
                    {voice.secondsElapsed}s
                  </span>
                  <button
                    type="button"
                    onClick={voice.cancelRecording}
                    aria-label={t("aiIntake.micCancelBtn")}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface-elevated text-fg-secondary hover:text-danger-text"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={voice.stopRecording}
                    aria-label={t("aiIntake.micDoneAria")}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <>
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      voice.status === "transcribing"
                        ? t("aiIntake.micTranscribing")
                        : t("officerAssistant.inputPlaceholder")
                    }
                    disabled={busy || voice.status === "transcribing"}
                    className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-fg placeholder:text-fg-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />

                  <button
                    type="button"
                    disabled={busy || voice.status === "transcribing"}
                    onClick={() => void voice.startRecording(locale)}
                    aria-label={t("aiIntake.micStartAria")}
                    title={t("aiIntake.micStartAria")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors hover:bg-surface-elevated hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {voice.status === "transcribing" ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Mic className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  {busy ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      aria-label={t("aiIntake.stopBtn")}
                      title={t("aiIntake.stopBtn")}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-solid text-white transition-colors hover:opacity-90"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!canSend}
                      aria-label={t("officerAssistant.sendBtn")}
                      title={t("officerAssistant.sendBtn")}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:border disabled:border-border-subtle disabled:bg-surface-elevated disabled:text-fg-muted disabled:hover:bg-surface-elevated"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Delete confirmation dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t("officerAssistant.deleteDialogTitle")}
        description={t("officerAssistant.deleteDialogDesc")}
      >
        <p className="text-sm text-fg-secondary">
          {deleteTarget ? `"${deleteTarget.title}"` : ""}
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button type="button" variant="danger" onClick={() => void handleConfirmDelete()}>
            {t("officerAssistant.deleteConfirmBtn")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
