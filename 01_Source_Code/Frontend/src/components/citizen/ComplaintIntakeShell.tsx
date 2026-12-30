"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileEdit, LoaderCircle, Lock, LogIn, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import AiIntakeAssistant from "./AiIntakeAssistant";
import SubmitComplaintForm, { type SelectedEvidenceFile } from "./SubmitComplaintForm";
import type { GeoCoordinates } from "@/components/ui/CurrentLocationInput";
import type { PolicyOptionsPayload } from "@/backend/services/policyOptionsService";
import { WARD_OPTIONS } from "@/data/dashboard";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";
import type { ComplaintCategory, ComplaintPriority } from "@/types/dashboard";
import type {
  IntakeChatMessage,
  IntakeDraft,
  IntakeFieldKey,
  IntakeMode,
  IntakeStep,
  IntakeTurnSnapshot,
  ManualFieldsMap,
  PartialIntakeDraft,
  PendingSuggestionsMap,
  PolicyAssessment,
} from "@/types/intake";

export function createInitialDraft(): IntakeDraft {
  return {
    title: "",
    category: "",
    categoryId: "",
    priority: "Medium",
    description: "",
    ward: WARD_OPTIONS[4],
    taluka: "",
    location: "",
    landmark: "",
    duration: "",
    impact: "",
  };
}

interface SharedDraftState {
  draft: IntakeDraft;
  manualFields: ManualFieldsMap;
  pendingSuggestions: PendingSuggestionsMap;
}

export interface LocalArchivedChat {
  id: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
  messages: IntakeChatMessage[];
  draft: IntakeDraft;
  manualFields: ManualFieldsMap;
  activeStep: IntakeStep;
  skippedSteps: Array<"duration" | "impact">;
  questionCount: number;
  draftReady: boolean;
  policy: PolicyAssessment | null;
  confidence: number | null;
}

function createSessionId(): string {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createInitialSharedState(): SharedDraftState {
  return {
    draft: createInitialDraft(),
    manualFields: {},
    pendingSuggestions: {},
  };
}

function isSameValue(field: IntakeFieldKey, current: IntakeDraft, incoming: string): boolean {
  return current[field].trim() === incoming.trim();
}

export default function ComplaintIntakeShell() {
  const { t } = useI18n();
  const { user, loading: authLoading, sessionReady } = useAuth();
  const [mode, setMode] = useState<IntakeMode>("ai");
  const [shared, setShared] = useState<SharedDraftState>(createInitialSharedState);
  const [geoCoords, setGeoCoords] = useState<GeoCoordinates | null>(null);
  const [files, setFiles] = useState<SelectedEvidenceFile[]>([]);
  const [policyOptions, setPolicyOptions] = useState<PolicyOptionsPayload>({
    policyVersion: null,
    categories: [],
    talukas: [],
  });

  // Load active policy categories and district talukas (no PII, no internal codes shown to citizens).
  useEffect(() => {
    let active = true;
    void fetch("/api/policy/options", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as PolicyOptionsPayload;
        if (active && Array.isArray(data.categories) && Array.isArray(data.talukas)) {
          setPolicyOptions(data);
        }
      })
      .catch(() => {
        // leave options empty gracefully if unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Active AI chat session ID & PostgreSQL-persisted chat history
  const [activeSessionId, setActiveSessionId] = useState<string>(createSessionId);
  const [archivedSessions, setArchivedSessions] = useState<LocalArchivedChat[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const customTitlesRef = useRef<Record<string, string>>({});

  // Lifted AI chat state so switching between Fill with AI and Fill Manually keeps progress.
  const [messages, setMessages] = useState<IntakeChatMessage[]>([]);
  const [activeStep, setActiveStep] = useState<IntakeStep>("issue");
  const [skippedSteps, setSkippedSteps] = useState<Array<"duration" | "impact">>([]);
  const [questionCount, setQuestionCount] = useState<number>(0);
  const [draftReady, setDraftReady] = useState<boolean>(false);
  const [policy, setPolicy] = useState<PolicyAssessment | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);

  // Load saved AI chat history from PostgreSQL on mount / auth change.
  const refreshSessions = useCallback(async () => {
    if (!sessionReady || !user) {
      setArchivedSessions([]);
      setLoadingHistory(false);
      return;
    }
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/intake/sessions", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { sessions?: LocalArchivedChat[] };
      if (Array.isArray(data.sessions)) {
        setArchivedSessions(data.sessions);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingHistory(false);
    }
  }, [sessionReady, user]);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  // Auto-save active conversation to PostgreSQL whenever messages or draft update.
  useEffect(() => {
    if (messages.length === 0 || !sessionReady || !user) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      const firstUser =
        messages.find((m) => m.role === "user" && !m.hiddenFromUi)?.content?.trim() ?? "";
      const customTitle = customTitlesRef.current[activeSessionId];
      const title = (customTitle || shared.draft.title.trim() || firstUser || "New Chat").slice(
        0,
        100,
      );

      void fetch("/api/intake/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeSessionId,
          title,
          userUid: user?.uid ?? undefined,
          userEmail: user?.email ?? undefined,
          messages,
          draft: shared.draft,
          manualFields: shared.manualFields,
          activeStep,
          skippedSteps,
          questionCount,
          draftReady,
          policy,
          confidence,
        }),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { session?: LocalArchivedChat };
          if (!data.session) return;
          const saved = data.session;
          setArchivedSessions((prev) => {
            const rest = prev.filter((item) => item.id !== saved.id);
            return [saved, ...rest].slice(0, 50);
          });
        })
        .catch(() => {
          // ignore transient save error
        });
    }, 450);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [
    activeSessionId,
    activeStep,
    confidence,
    draftReady,
    messages,
    policy,
    questionCount,
    shared.draft,
    shared.manualFields,
    skippedSteps,
    user?.email,
    user?.uid,
  ]);

  const handleManualFieldChange = useCallback(
    <K extends IntakeFieldKey>(field: K, value: IntakeDraft[K]) => {
      setShared((prev) => {
        const nextPending = { ...prev.pendingSuggestions };
        delete nextPending[field];
        return {
          draft: { ...prev.draft, [field]: value },
          manualFields: prev.manualFields[field]
            ? prev.manualFields
            : { ...prev.manualFields, [field]: true },
          pendingSuggestions: nextPending,
        };
      });
    },
    [],
  );

  const applyAiExtractedDraft = useCallback(
    (
      extracted: PartialIntakeDraft,
      nextPolicy: PolicyAssessment,
      nextConfidence: number,
    ) => {
      setPolicy(nextPolicy);
      setConfidence(nextConfidence);

      setShared((prev) => {
        const nextDraft = { ...prev.draft };
        const nextPending = { ...prev.pendingSuggestions };

        (Object.keys(extracted) as IntakeFieldKey[]).forEach((field) => {
          const incoming = extracted[field];
          if (typeof incoming !== "string" || !incoming.trim()) return;

          // Rule: AI-suggested categoryId is ALWAYS shown as a suggestion the citizen must confirm or change.
          if (field === "categoryId") {
            const normalizedId = incoming.trim().toUpperCase();
            if (prev.draft.categoryId !== normalizedId) {
              nextPending.categoryId = normalizedId;
            }
            return;
          }

          // Never overwrite a field the citizen manually typed without asking.
          if (prev.manualFields[field]) {
            if (!isSameValue(field, prev.draft, incoming)) {
              nextPending[field] = incoming.trim();
            }
            return;
          }

          if (field === "category") {
            nextDraft.category = incoming as ComplaintCategory;
          } else if (field === "priority") {
            nextDraft.priority = incoming as ComplaintPriority;
          } else {
            nextDraft[field] = incoming.trim();
          }
        });

        return {
          draft: nextDraft,
          manualFields: prev.manualFields,
          pendingSuggestions: nextPending,
        };
      });
    },
    [],
  );

  const acceptSuggestion = useCallback(
    (field: IntakeFieldKey) => {
      setShared((prev) => {
        const value = prev.pendingSuggestions[field];
        if (!value) return prev;
        const nextPending = { ...prev.pendingSuggestions };
        delete nextPending[field];
        if (field === "categoryId") {
          const matched = policyOptions.categories.find((c) => c.categoryId === value);
          return {
            draft: {
              ...prev.draft,
              categoryId: value,
              ...(matched?.uiCategory ? { category: matched.uiCategory } : {}),
            },
            manualFields: { ...prev.manualFields, categoryId: true },
            pendingSuggestions: nextPending,
          };
        }
        const nextDraft =
          field === "category"
            ? { ...prev.draft, category: value as ComplaintCategory }
            : field === "priority"
              ? { ...prev.draft, priority: value as ComplaintPriority }
              : { ...prev.draft, [field]: value };
        return {
          draft: nextDraft,
          manualFields: prev.manualFields,
          pendingSuggestions: nextPending,
        };
      });
    },
    [policyOptions.categories],
  );

  const dismissSuggestion = useCallback((field: IntakeFieldKey) => {
    setShared((prev) => {
      if (!(field in prev.pendingSuggestions)) return prev;
      const nextPending = { ...prev.pendingSuggestions };
      delete nextPending[field];
      return {
        draft: prev.draft,
        manualFields: prev.manualFields,
        pendingSuggestions: nextPending,
      };
    });
  }, []);

  const restoreSnapshot = useCallback((snapshot: IntakeTurnSnapshot) => {
    setShared({
      draft: snapshot.draft,
      manualFields: snapshot.manualFields,
      pendingSuggestions: snapshot.pendingSuggestions,
    });
    setActiveStep(snapshot.activeStep);
    setSkippedSteps(snapshot.skippedSteps);
    setQuestionCount(snapshot.questionCount);
    setDraftReady(snapshot.draftReady);
    setPolicy(snapshot.policy);
    setConfidence(snapshot.confidence);
  }, []);

  const handleFilesChange = useCallback(
    (
      updater:
        | SelectedEvidenceFile[]
        | ((prev: SelectedEvidenceFile[]) => SelectedEvidenceFile[]),
    ) => {
      setFiles((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        const nextIds = new Set(next.map((f) => f.id));
        for (const item of prev) {
          if (item.previewUrl && !nextIds.has(item.id)) {
            URL.revokeObjectURL(item.previewUrl);
          }
        }
        return next;
      });
    },
    [],
  );

  const resetAll = useCallback(() => {
    setShared(createInitialSharedState());
    setGeoCoords(null);
    setFiles((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    setActiveSessionId(createSessionId());
    setMessages([]);
    setActiveStep("issue");
    setSkippedSteps([]);
    setQuestionCount(0);
    setDraftReady(false);
    setPolicy(null);
    setConfidence(null);
  }, []);

  const resetConversationOnly = useCallback(() => {
    setActiveSessionId(createSessionId());
    setMessages([]);
    setActiveStep("issue");
    setSkippedSteps([]);
    setQuestionCount(0);
    setDraftReady(false);
    setPolicy(null);
    setConfidence(null);
    setShared(createInitialSharedState());
  }, []);

  const handleSelectSession = useCallback((session: LocalArchivedChat) => {
    setActiveSessionId(session.id);
    if (session.title) {
      customTitlesRef.current[session.id] = session.title;
    }
    setMessages(session.messages);
    setShared({
      draft: { ...createInitialDraft(), ...session.draft },
      manualFields: session.manualFields ?? {},
      pendingSuggestions: {},
    });
    setActiveStep(session.activeStep || "issue");
    setSkippedSteps(session.skippedSteps ?? []);
    setQuestionCount(session.questionCount ?? 0);
    setDraftReady(Boolean(session.draftReady));
    setPolicy(session.policy ?? null);
    setConfidence(session.confidence ?? null);
  }, []);

  const handleRenameSession = useCallback(async (id: string, nextTitle: string) => {
    const cleaned = nextTitle.trim().slice(0, 120);
    if (!cleaned) return;
    customTitlesRef.current[id] = cleaned;
    setArchivedSessions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title: cleaned } : item)),
    );
    try {
      const res = await fetch(`/api/intake/sessions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleaned }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { session?: LocalArchivedChat };
      if (data.session) {
        const updated = data.session;
        setArchivedSessions((prev) =>
          prev.map((item) => (item.id === id ? updated : item)),
        );
      }
    } catch {
      // ignore transient rename errors
    }
  }, []);

  const handleDeleteSession = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/intake/sessions/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (!res.ok) return;
        setArchivedSessions((prev) => prev.filter((item) => item.id !== id));
        if (id === activeSessionId) {
          resetConversationOnly();
        }
      } catch {
        // ignore transient delete errors
      }
    },
    [activeSessionId, resetConversationOnly],
  );

  if (authLoading) {
    return (
      <section className="flex min-h-[340px] flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-surface p-8 text-center shadow-card">
        <LoaderCircle className="h-7 w-7 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium text-fg-secondary">Checking login session...</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="mx-auto flex min-h-[360px] max-w-xl flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface p-8 text-center shadow-card sm:p-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent-ring bg-accent-soft text-accent-text">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-xl font-bold tracking-tight text-fg sm:text-2xl">
          Login Required to Submit a Complaint
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-fg-secondary">
          Please sign in with your NEXTCIV account to file a civic grievance, save your ticket ID,
          and track live status updates.
        </p>
        <div className="mt-6 flex w-full flex-col justify-center gap-2.5 sm:w-auto sm:flex-row">
          <Link
            href="/login?from=citizen&next=/complaints/new"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Login / Sign Up
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border-subtle bg-surface-elevated px-5 text-sm font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-fg"
          >
            Back to Dashboard
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Mode switcher: Fill with AI / Fill Manually */}
      <div
        role="tablist"
        aria-label={t("aiIntake.modeSwitchAria")}
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-border-subtle bg-surface p-1.5 shadow-card sm:inline-grid sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          id="tab-ai-intake"
          aria-selected={mode === "ai"}
          aria-controls="panel-ai-intake"
          onClick={() => setMode("ai")}
          className={cn(
            "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
            mode === "ai"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
          )}
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t("aiIntake.modeAi")}</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-manual-intake"
          aria-selected={mode === "manual"}
          aria-controls="panel-manual-intake"
          onClick={() => setMode("manual")}
          className={cn(
            "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
            mode === "manual"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
          )}
        >
          <FileEdit className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t("aiIntake.modeManual")}</span>
        </button>
      </div>

      {mode === "ai" ? (
        <div id="panel-ai-intake" role="tabpanel" aria-labelledby="tab-ai-intake">
          <AiIntakeAssistant
            draft={shared.draft}
            manualFields={shared.manualFields}
            pendingSuggestions={shared.pendingSuggestions}
            geoCoords={geoCoords}
            files={files}
            messages={messages}
            activeStep={activeStep}
            skippedSteps={skippedSteps}
            questionCount={questionCount}
            draftReady={draftReady}
            policy={policy}
            confidence={confidence}
            onMessagesChange={setMessages}
            onActiveStepChange={setActiveStep}
            onSkippedStepsChange={setSkippedSteps}
            onQuestionCountChange={setQuestionCount}
            onDraftReadyChange={setDraftReady}
            onPolicyChange={setPolicy}
            onApplyAiDraft={applyAiExtractedDraft}
            onManualFieldChange={handleManualFieldChange}
            onGeoCoordsChange={setGeoCoords}
            onFilesChange={handleFilesChange}
            onRestoreSnapshot={restoreSnapshot}
            onAcceptSuggestion={acceptSuggestion}
            onDismissSuggestion={dismissSuggestion}
            onSwitchToManual={() => setMode("manual")}
            onStartOver={resetConversationOnly}
            archivedCount={archivedSessions.length}
            chatSessions={archivedSessions}
            activeSessionId={activeSessionId}
            loadingHistory={loadingHistory}
            onSelectSession={handleSelectSession}
            onRenameSession={handleRenameSession}
            onDeleteSession={handleDeleteSession}
            policyOptions={policyOptions}
          />
        </div>
      ) : (
        <div id="panel-manual-intake" role="tabpanel" aria-labelledby="tab-manual-intake">
          <SubmitComplaintForm
            draft={shared.draft}
            pendingSuggestions={shared.pendingSuggestions}
            policy={policy}
            policyOptions={policyOptions}
            geoCoords={geoCoords}
            files={files}
            onFieldChange={handleManualFieldChange}
            onGeoCoordsChange={setGeoCoords}
            onFilesChange={handleFilesChange}
            onAcceptSuggestion={acceptSuggestion}
            onDismissSuggestion={dismissSuggestion}
            onReset={resetAll}
          />
        </div>
      )}
    </div>
  );
}
