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
  Bot,
  Check,
  History,
  LoaderCircle,
  Lock,
  Mic,
  Pencil,
  Plus,
  SendHorizontal,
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
import { cn, formatDate } from "@/lib/format";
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
        // Non-blocking: chat still functions even if history migration is pending.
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
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-3.5">
        <h3 className="flex items-center gap-2 font-serif text-sm font-semibold text-fg">
          <History className="h-4 w-4 text-info-text" aria-hidden="true" />
          {t("officerAssistant.historyTitle")}
        </h3>
        <Button type="button" variant="secondary" size="sm" onClick={handleNewChat}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("officerAssistant.newChatBtn")}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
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
          <ul className="space-y-1.5">
            {sessions.map((s) => {
              const active = s.id === sessionId;
              const isRenaming = renamingId === s.id;
              return (
                <li
                  key={s.id}
                  className={cn(
                    "group rounded-xl border px-3 py-2 transition-colors",
                    active
                      ? "border-accent-ring bg-accent-soft"
                      : "border-transparent hover:border-border-subtle hover:bg-surface-elevated",
                  )}
                >
                  {isRenaming ? (
                    <div className="flex items-center gap-1.5">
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
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOpenSession(s)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-medium text-fg">{s.title}</p>
                        <p className="mt-0.5 text-[11px] text-fg-muted">
                          {formatDate(s.updatedAt.slice(0, 10), locale)}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(s.id);
                            setRenameDraft(s.title);
                          }}
                          aria-label={t("officerAssistant.renameAria")}
                          className="rounded p-1 text-fg-muted hover:bg-surface hover:text-fg"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={t("officerAssistant.deleteAria")}
                          className="rounded p-1 text-fg-muted hover:bg-danger-soft hover:text-danger-text"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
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
                  ? "border-border-subtle bg-surface-elevated text-fg-secondary"
                  : "border-danger-ring bg-danger-soft text-danger-text",
            )}
          >
            <div className="flex items-center gap-1.5 font-mono font-semibold">
              <Wrench className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{card.toolName}</span>
              {card.masked && (
                <span className="rounded bg-surface/80 px-1.5 py-0.5 text-[10px] font-sans">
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

  return (
    <div className="space-y-5">
      {/* Top context toolbar */}
      <section className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div className="flex min-w-0 flex-1 items-end gap-2.5">
          <button
            type="button"
            onClick={() => setHistoryDrawerOpen(true)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-elevated px-3 text-sm font-medium text-fg-secondary hover:border-border-strong hover:text-fg lg:hidden"
            aria-label={t("officerAssistant.historyTitle")}
          >
            <History className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <label
              htmlFor="assistant-case"
              className="block text-xs font-medium uppercase tracking-wide text-fg-muted"
            >
              {t("officerAssistant.caseLabel")}
            </label>
            <select
              id="assistant-case"
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-subtle bg-surface-elevated px-3.5 text-sm text-fg focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">{t("officerAssistant.noCaseSelected")}</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} — {c.title} ({c.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          disabled={busy || !selectedCaseId}
          onClick={() => void runTurn("summarize", messages)}
        >
          {busy ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          {t("officerAssistant.summarizeBtn")}
        </Button>
      </section>

      {/* Main layout: desktop history sidebar + chat column */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[270px_minmax(0,1fr)]">
        <aside className="hidden h-[580px] overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card lg:block">
          {renderHistoryContent()}
        </aside>

        {/* Mobile history drawer */}
        {historyDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setHistoryDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col bg-surface shadow-elevated">
              <div className="flex justify-end border-b border-border-subtle px-3 py-2">
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  aria-label={t("common.close")}
                  className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-elevated"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1">{renderHistoryContent()}</div>
            </div>
          </div>
        )}

        <section className="flex h-[580px] flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
            {messages.length === 0 && !busy ? (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-info-soft text-info-text">
                  <Bot className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-serif text-xl font-semibold text-fg">
                  {t("officerAssistant.emptyTitle")}
                </h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-fg-secondary">
                  {t("officerAssistant.emptyDesc")}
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
                      <div className="w-full max-w-[85%] space-y-2 rounded-2xl border border-brand-500 bg-surface-elevated p-3">
                        <textarea
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          rows={3}
                          className="w-full resize-none rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-fg focus:outline-none"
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
                      <div className="group flex max-w-[85%] items-start gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingMessageId(msg.id);
                            setEditDraft(msg.content);
                          }}
                          aria-label={t("officerAssistant.editMessageAria")}
                          title={t("officerAssistant.editMessageAria")}
                          className="mt-2 rounded-lg p-1.5 text-fg-muted opacity-0 transition-opacity hover:bg-surface-elevated hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <div className="rounded-2xl bg-surface-elevated px-4 py-3 text-sm text-fg">
                          {msg.content}
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="max-w-[94%] space-y-2.5">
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
              <div className="max-w-[94%] space-y-2.5">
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
              <p className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text">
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

          {/* Composer */}
          <form onSubmit={handleSubmit} className="border-t border-border-subtle p-3.5 sm:p-4">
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

            <div className="flex items-end gap-2 rounded-2xl border border-border-subtle bg-surface-elevated px-3 py-2 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
              {voice.status === "recording" ? (
                <div className="flex h-10 flex-1 items-center gap-2">
                  <div className="flex flex-1 items-center gap-0.5 overflow-hidden">
                    {voice.levels.map((lvl, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full bg-brand-600 transition-all duration-75"
                        style={{ height: `${Math.round(lvl * 24)}px` }}
                      />
                    ))}
                  </div>
                  <span className="shrink-0 text-xs font-mono text-fg-muted">
                    {voice.secondsElapsed}s
                  </span>
                  <button
                    type="button"
                    onClick={voice.cancelRecording}
                    aria-label={t("aiIntake.micCancelBtn")}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface text-fg-secondary hover:text-danger-text"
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
                    className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm text-fg placeholder:text-fg-muted focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={busy || voice.status === "transcribing"}
                    onClick={() => void voice.startRecording(locale)}
                    aria-label={t("aiIntake.micStartAria")}
                    title={t("aiIntake.micStartAria")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors hover:bg-surface hover:text-fg disabled:opacity-50"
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
                      disabled={!input.trim()}
                      aria-label={t("officerAssistant.sendBtn")}
                      title={t("officerAssistant.sendBtn")}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          </form>
        </section>
      </div>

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
