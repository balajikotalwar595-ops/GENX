"use client";

import { useState, type FormEvent } from "react";
import { Bot, LoaderCircle, Lock, Send, Sparkles } from "lucide-react";
import Button from "@/components/ui/Button";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";

interface CaseOption {
  id: string;
  title: string;
  status: string;
}

interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citedIds?: string[];
  withheldSensitive?: boolean;
}

export default function OfficerAssistantView({
  cases,
  initialCaseId,
}: {
  cases: CaseOption[];
  initialCaseId?: string;
}) {
  const { t } = useI18n();
  const [selectedCaseId, setSelectedCaseId] = useState<string>(initialCaseId ?? "");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const sendRequest = async (mode: "summarize" | "chat", question?: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);

    const userMsg: AssistantMessage | null =
      mode === "summarize"
        ? {
            id: `u-${Date.now()}`,
            role: "user",
            content: `${t("officerAssistant.summarizeBtn")}${selectedCaseId ? ` (${selectedCaseId})` : ""}`,
          }
        : question?.trim()
          ? {
              id: `u-${Date.now()}`,
              role: "user",
              content: question.trim(),
            }
          : null;

    if (userMsg) {
      setMessages((prev) => [...prev, userMsg]);
    }
    if (mode === "chat") setInput("");

    try {
      const res = await fetch("/api/officer/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          complaintId: selectedCaseId || undefined,
          question: mode === "chat" ? question?.trim() : undefined,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        citedIds?: string[];
        withheldSensitive?: boolean;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        setError(data.error ?? t("officerAssistant.errorFallback"));
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply!,
          citedIds: data.citedIds ?? [],
          withheldSensitive: Boolean(data.withheldSensitive),
        },
      ]);
    } catch {
      setError(t("officerAssistant.errorFallback"));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    if (!input.trim()) return;
    void sendRequest("chat", input.trim());
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:flex-row sm:items-end sm:justify-between sm:p-6">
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

        <Button
          type="button"
          variant="primary"
          size="lg"
          disabled={busy || !selectedCaseId}
          onClick={() => void sendRequest("summarize")}
        >
          {busy ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          {t("officerAssistant.summarizeBtn")}
        </Button>
      </section>

      <section className="flex min-h-[440px] flex-col rounded-2xl border border-border-subtle bg-surface shadow-card">
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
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
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col",
                  msg.role === "user" ? "items-end" : "items-start",
                )}
              >
                {msg.role === "user" ? (
                  <div className="max-w-[85%] rounded-2xl bg-surface-elevated px-4 py-3 text-sm text-fg">
                    {msg.content}
                  </div>
                ) : (
                  <div className="max-w-[92%] space-y-2">
                    {msg.withheldSensitive && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-danger-ring bg-danger-soft px-3 py-1 text-xs font-semibold text-danger-text">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("officerOps.intelProtectedBadge")}
                      </span>
                    )}
                    <p className="whitespace-pre-line font-serif text-base leading-relaxed text-fg">
                      {msg.content}
                    </p>
                    {msg.citedIds && msg.citedIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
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
                  </div>
                )}
              </div>
            ))
          )}

          {busy && (
            <div className="flex items-center gap-2 text-sm text-fg-muted">
              <LoaderCircle className="h-4 w-4 animate-spin text-info-text" aria-hidden="true" />
              {t("officerAssistant.thinking")}
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-danger-ring bg-danger-soft px-4 py-3 text-sm text-danger-text"
            >
              {error}
            </p>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 border-t border-border-subtle p-4 sm:p-5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("officerAssistant.inputPlaceholder")}
            disabled={busy}
            className="h-11 flex-1 rounded-xl border border-border-subtle bg-surface-elevated px-4 text-sm text-fg placeholder:text-fg-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <Button type="submit" variant="primary" size="lg" disabled={busy || !input.trim()}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {t("officerAssistant.sendBtn")}
          </Button>
        </form>
      </section>
    </div>
  );
}
