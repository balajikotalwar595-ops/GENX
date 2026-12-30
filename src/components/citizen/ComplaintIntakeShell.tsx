"use client";

import { useCallback, useState } from "react";
import { FileEdit, Sparkles } from "lucide-react";
import AiIntakeAssistant from "./AiIntakeAssistant";
import SubmitComplaintForm, { type SelectedEvidenceFile } from "./SubmitComplaintForm";
import type { GeoCoordinates } from "@/components/ui/CurrentLocationInput";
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
    priority: "Medium",
    description: "",
    ward: WARD_OPTIONS[4],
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
  const [mode, setMode] = useState<IntakeMode>("ai");
  const [shared, setShared] = useState<SharedDraftState>(createInitialSharedState);
  const [geoCoords, setGeoCoords] = useState<GeoCoordinates | null>(null);
  const [files, setFiles] = useState<SelectedEvidenceFile[]>([]);

  // Lifted AI chat state so switching between Fill with AI and Fill Manually keeps progress.
  const [messages, setMessages] = useState<IntakeChatMessage[]>([]);
  const [activeStep, setActiveStep] = useState<IntakeStep>("issue");
  const [skippedSteps, setSkippedSteps] = useState<Array<"duration" | "impact">>([]);
  const [questionCount, setQuestionCount] = useState<number>(0);
  const [draftReady, setDraftReady] = useState<boolean>(false);
  const [policy, setPolicy] = useState<PolicyAssessment | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  // Temporary in-memory chat archive for Part 1 (replaced by PostgreSQL in Part 3).
  const [archivedSessions, setArchivedSessions] = useState<LocalArchivedChat[]>([]);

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

  const acceptSuggestion = useCallback((field: IntakeFieldKey) => {
    setShared((prev) => {
      const value = prev.pendingSuggestions[field];
      if (!value) return prev;
      const nextPending = { ...prev.pendingSuggestions };
      delete nextPending[field];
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
  }, []);

  const dismissSuggestion = useCallback((field: IntakeFieldKey) => {
    setShared((prev) => {
      if (!(field in prev.pendingSuggestions)) return prev;
      const nextPending = { ...prev.pendingSuggestions };
      delete nextPending[field];
      return {
        ...prev,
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

  const handleFilesChange = useCallback((next: SelectedEvidenceFile[]) => {
    setFiles((prev) => {
      const nextIds = new Set(next.map((f) => f.id));
      for (const item of prev) {
        if (item.previewUrl && !nextIds.has(item.id)) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
      return next;
    });
  }, []);

  const resetAll = useCallback(() => {
    setShared(createInitialSharedState());
    setGeoCoords(null);
    setFiles((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    setMessages([]);
    setActiveStep("issue");
    setSkippedSteps([]);
    setQuestionCount(0);
    setDraftReady(false);
    setPolicy(null);
    setConfidence(null);
  }, []);

  const resetConversationOnly = useCallback(() => {
    const firstUser = messages.find((m) => m.role === "user")?.content?.trim() ?? "";
    const hasContent =
      messages.length > 0 ||
      Boolean(shared.draft.title.trim() || shared.draft.description.trim() || shared.draft.location.trim());

    if (hasContent) {
      const archiveEntry: LocalArchivedChat = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: (shared.draft.title.trim() || firstUser || "Previous chat").slice(0, 80),
        createdAt: new Date().toISOString(),
        messages,
        draft: shared.draft,
        manualFields: shared.manualFields,
        activeStep,
        skippedSteps,
        questionCount,
        draftReady,
        policy,
        confidence,
      };
      setArchivedSessions((prev) => [archiveEntry, ...prev].slice(0, 20));
    }

    setMessages([]);
    setActiveStep("issue");
    setSkippedSteps([]);
    setQuestionCount(0);
    setDraftReady(false);
    setPolicy(null);
    setConfidence(null);
    setShared(createInitialSharedState());
  }, [
    activeStep,
    confidence,
    draftReady,
    messages,
    policy,
    questionCount,
    shared.draft,
    shared.manualFields,
    skippedSteps,
  ]);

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
          />
        </div>
      ) : (
        <div id="panel-manual-intake" role="tabpanel" aria-labelledby="tab-manual-intake">
          <SubmitComplaintForm
            draft={shared.draft}
            pendingSuggestions={shared.pendingSuggestions}
            policy={policy}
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
