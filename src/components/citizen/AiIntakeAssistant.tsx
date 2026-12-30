"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileEdit,
  FileText,
  LoaderCircle,
  LocateFixed,
  Lock,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  PanelLeft,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import type { GeoCoordinates } from "@/components/ui/CurrentLocationInput";
import type { PolicyOptionsPayload } from "@/backend/services/policyOptionsService";
import type { LocalArchivedChat } from "./ComplaintIntakeShell";
import type { FilesUpdater, SelectedEvidenceFile } from "./SubmitComplaintForm";
import {
  analyzeEvidenceFileOnClient,
  createCompressedPreviewDataUrl,
} from "@/lib/evidenceMetadata";
import AiMessageActions from "./AiMessageActions";
import LiveCameraCaptureDialog from "./LiveCameraCaptureDialog";
import { useIntakeTts } from "./useIntakeTts";
import { useVoiceRecorder, type VoiceErrorCode } from "./useVoiceRecorder";
import {
  EMERGENCY_COPY,
  EMERGENCY_NUMBER,
  INTAKE_LIMITS,
  MAX_AI_QUESTIONS,
  detectEmergencyKindsFromText,
} from "@/backend/config/temporaryIntakePolicy";
import { COMPLAINT_CATEGORIES, WARD_OPTIONS } from "@/data/dashboard";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import {
  localizePolicyCategoryGroup,
  localizePolicySubcategory,
  localizeTaluka,
} from "@/i18n/policyLabels";
import { createComplaintViaApi, getTicketCode } from "@/lib/complaintStore";
import { cn, formatFileSize } from "@/lib/format";
import {
  detectCurrentLocationAdvanced,
  queryGeolocationPermission,
  WARD_COORDINATES,
} from "@/lib/locationAuto";
import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  EvidencePreview,
} from "@/types/dashboard";
import type {
  IntakeChatAttachment,
  IntakeChatMessage,
  IntakeDraft,
  IntakeFieldKey,
  IntakeStep,
  IntakeStreamEvent,
  IntakeTurnSnapshot,
  LocationToolState,
  ManualFieldsMap,
  PartialIntakeDraft,
  PendingSuggestionsMap,
  PolicyAssessment,
} from "@/types/intake";

const STEPS: readonly IntakeStep[] = ["issue", "duration", "location", "impact", "review"] as const;
const MAX_UPLOAD_FILES = 4;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

const DETECTED_LOCATION_PLACEHOLDER: Record<Locale, string> = {
  en: "Detected current area (please confirm street or landmark)",
  hi: "वर्तमान क्षेत्र मिला (कृपया सड़क या लैंडमार्क लिखें)",
  mr: "सध्याचे ठिकाण सापडले (कृपया रस्ता किंवा खूण लिहा)",
};

const COMPOSER_LOCALE_OPTIONS: ReadonlyArray<{ code: Locale; label: string }> = [
  { code: "en", label: "EN" },
  { code: "hi", label: "हिंदी" },
  { code: "mr", label: "मराठी" },
];

interface AiIntakeAssistantProps {
  draft: IntakeDraft;
  manualFields: ManualFieldsMap;
  pendingSuggestions: PendingSuggestionsMap;
  geoCoords: GeoCoordinates | null;
  files: SelectedEvidenceFile[];
  messages: IntakeChatMessage[];
  activeStep: IntakeStep;
  skippedSteps: Array<"duration" | "impact">;
  questionCount: number;
  draftReady: boolean;
  policy: PolicyAssessment | null;
  confidence: number | null;
  onMessagesChange: (next: IntakeChatMessage[]) => void;
  onActiveStepChange: (step: IntakeStep) => void;
  onSkippedStepsChange: (steps: Array<"duration" | "impact">) => void;
  onQuestionCountChange: (count: number) => void;
  onDraftReadyChange: (ready: boolean) => void;
  onPolicyChange: (policy: PolicyAssessment | null) => void;
  onApplyAiDraft: (
    extracted: PartialIntakeDraft,
    policy: PolicyAssessment,
    confidence: number,
  ) => void;
  onManualFieldChange: <K extends IntakeFieldKey>(field: K, value: IntakeDraft[K]) => void;
  onGeoCoordsChange: (coords: GeoCoordinates | null) => void;
  onFilesChange: (updater: FilesUpdater) => void;
  onRestoreSnapshot: (snapshot: IntakeTurnSnapshot) => void;
  onAcceptSuggestion: (field: IntakeFieldKey) => void;
  onDismissSuggestion: (field: IntakeFieldKey) => void;
  onSwitchToManual: () => void;
  onStartOver: () => void;
  archivedCount: number;
  chatSessions?: LocalArchivedChat[];
  activeSessionId?: string;
  loadingHistory?: boolean;
  onSelectSession?: (session: LocalArchivedChat) => void;
  onRenameSession?: (id: string, nextTitle: string) => void | Promise<void>;
  onDeleteSession?: (id: string) => void | Promise<void>;
  policyOptions?: PolicyOptionsPayload;
}

function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeDraftForRequest(draft: IntakeDraft): PartialIntakeDraft {
  // Strictly sends ONLY non-PII complaint fields clamped to server schema bounds (never name, email, phone, or GPS coords).
  const out: PartialIntakeDraft = {};
  if (draft.title.trim()) out.title = draft.title.trim().slice(0, 160);
  if (draft.category) out.category = draft.category;
  if (draft.categoryId) out.categoryId = draft.categoryId;
  if (draft.priority) out.priority = draft.priority;
  if (draft.description.trim()) out.description = draft.description.trim().slice(0, 5000);
  if (draft.ward.trim()) out.ward = draft.ward.trim().slice(0, 120);
  if (draft.taluka.trim()) out.taluka = draft.taluka.trim().slice(0, 80);
  if (draft.location.trim()) out.location = draft.location.trim().slice(0, 240);
  if (draft.landmark.trim()) out.landmark = draft.landmark.trim().slice(0, 200);
  if (draft.duration.trim()) out.duration = draft.duration.trim().slice(0, 200);
  if (draft.impact.trim()) out.impact = draft.impact.trim().slice(0, 400);
  return out;
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const STEP_LABEL_KEY: Record<IntakeStep, string> = {
  issue: "aiIntake.stepIssue",
  duration: "aiIntake.stepDuration",
  location: "aiIntake.stepLocation",
  impact: "aiIntake.stepImpact",
  review: "aiIntake.stepReview",
};

const REASON_LABEL_KEY: Record<string, string> = {
  emergency_fire: "aiIntake.reasonEmergencyFire",
  emergency_electric_shock: "aiIntake.reasonEmergencyElectric",
  emergency_injury: "aiIntake.reasonEmergencyInjury",
  emergency_violence: "aiIntake.reasonEmergencyViolence",
  sensitive_harassment: "aiIntake.reasonSensitive",
  sensitive_corruption: "aiIntake.reasonSensitive",
  sensitive_minor_safety: "aiIntake.reasonSensitive",
  sensitive_structural_hazard: "aiIntake.reasonSensitive",
  sensitive_gas_chemical: "aiIntake.reasonSensitive",
  sensitive_medical_crisis: "aiIntake.reasonSensitive",
  low_confidence: "aiIntake.reasonLowConfidence",
  llm_flagged_sensitive: "aiIntake.reasonSensitive",
  ai_unavailable: "aiIntake.reasonAiUnavailable",
};

const FEEDBACK_TOAST_TEXT: Record<Locale, string> = {
  en: "Thank you for your feedback",
  hi: "आपकी प्रतिक्रिया के लिए धन्यवाद",
  mr: "तुमच्या अभिप्रायाबद्दल धन्यवाद",
};

const STT_ERROR_KEY: Record<VoiceErrorCode, string> = {
  unsupported: "aiIntake.sttErrUnsupported",
  insecure_context: "aiIntake.sttErrInsecureContext",
  permission_denied: "aiIntake.sttErrPermissionDenied",
  no_mic: "aiIntake.sttErrNoMic",
  too_large: "aiIntake.sttErrTooLarge",
  empty_transcript: "aiIntake.sttErrEmpty",
  rate_limited: "aiIntake.sttErrRateLimited",
  stt_server_off: "aiIntake.sttErrServerOff",
  stt_unavailable: "aiIntake.sttErrUnavailable",
};

export default function AiIntakeAssistant({
  draft,
  manualFields,
  pendingSuggestions,
  geoCoords,
  files,
  messages,
  activeStep,
  skippedSteps,
  questionCount,
  draftReady,
  policy,
  confidence,
  onMessagesChange,
  onActiveStepChange,
  onSkippedStepsChange,
  onQuestionCountChange,
  onDraftReadyChange,
  onPolicyChange,
  onApplyAiDraft,
  onManualFieldChange,
  onGeoCoordsChange,
  onFilesChange,
  onRestoreSnapshot,
  onAcceptSuggestion,
  onDismissSuggestion,
  onSwitchToManual,
  onStartOver,
  archivedCount,
  chatSessions = [],
  activeSessionId,
  loadingHistory = false,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  policyOptions = { policyVersion: null, categories: [], talukas: [] },
}: AiIntakeAssistantProps) {
  const { locale: siteLocale, t, tCategory, tPriority } = useI18n();
  const { user } = useAuth();
  const [chatLocale, setChatLocale] = useState<Locale>(siteLocale);
  const [localeOverridden, setLocaleOverridden] = useState<boolean>(false);

  const [input, setInput] = useState<string>("");
  const [streaming, setStreaming] = useState<boolean>(false);
  const [streamingText, setStreamingText] = useState<string>("");
  const [stoppedNotice, setStoppedNotice] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<IntakeFieldKey | null>(null);
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [transcriptNotice, setTranscriptNotice] = useState<boolean>(false);
  const [draftSelections, setDraftSelections] = useState<Record<string, string>>({});
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [copiedUserMsgId, setCopiedUserMsgId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [historyWidth, setHistoryWidth] = useState<number>(288);
  const [resizingHistory, setResizingHistory] = useState<boolean>(false);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");
  const [historySearchOpen, setHistorySearchOpen] = useState<boolean>(false);
  const [historyQuery, setHistoryQuery] = useState<string>("");
  const [autoLocState, setAutoLocState] = useState<"idle" | "detecting" | "ready" | "denied">("idle");
  const [aiSubmitting, setAiSubmitting] = useState<boolean>(false);
  const [aiSubmitError, setAiSubmitError] = useState<string | null>(null);
  const [aiSubmittedRecord, setAiSubmittedRecord] = useState<ComplaintDetail | null>(null);
  const [copiedAiTicket, setCopiedAiTicket] = useState<boolean>(false);
  const aiAutoLocTriggeredRef = useRef<boolean>(false);
  const chatSectionRef = useRef<HTMLElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rawFilesRef = useRef<Map<string, File>>(new Map());
  const [sentFileIds, setSentFileIds] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);

  const pendingComposerFiles = files.filter((f) => !sentFileIds.includes(f.id));

  useEffect(() => {
    setSentFileIds([]);
  }, [activeSessionId]);

  const startResizingHistory = (event: React.PointerEvent<HTMLDivElement>): void => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = historyWidth;
    const containerWidth = chatSectionRef.current?.getBoundingClientRect().width ?? 640;
    const maxWidth = Math.max(240, Math.min(520, Math.floor(containerWidth * 0.85)));
    setResizingHistory(true);

    const onPointerMove = (moveEvent: PointerEvent): void => {
      const next = Math.min(maxWidth, Math.max(220, startWidth + (moveEvent.clientX - startX)));
      setHistoryWidth(next);
    };
    const onPointerUp = (): void => {
      setResizingHistory(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const commitSessionRename = (sessionId: string): void => {
    const cleaned = renameDraft.trim();
    if (cleaned) {
      void onRenameSession?.(sessionId, cleaned);
    }
    setRenamingSessionId(null);
    setRenameDraft("");
  };

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const composingRef = useRef<boolean>(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endOfChatRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<IntakeChatMessage[]>(messages);
  messagesRef.current = messages;

  // Keep composer language synced to site language until the user selects one inside the composer.
  useEffect(() => {
    if (!localeOverridden) {
      setChatLocale(siteLocale);
    }
  }, [siteLocale, localeOverridden]);

  const tts = useIntakeTts();
  const recorder = useVoiceRecorder((transcript) => {
    setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
    setTranscriptNotice(true);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  });

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showFeedbackToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setFeedbackToast(FEEDBACK_TOAST_TEXT[chatLocale]);
    toastTimerRef.current = setTimeout(() => {
      setFeedbackToast(null);
    }, 2500);
  };

  // Auto-grow composer textarea up to 5 lines without showing a resize handle.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || recorder.status === "recording") return;
    el.style.height = "auto";
    const styles = window.getComputedStyle(el);
    const lineHeight = Number.parseFloat(styles.lineHeight) || 22;
    const paddingTop = Number.parseFloat(styles.paddingTop) || 0;
    const paddingBottom = Number.parseFloat(styles.paddingBottom) || 0;
    const maxHeight = Math.round(lineHeight * 5 + paddingTop + paddingBottom);
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [input, recorder.status]);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, streamingText]);

  const activeStepIndex = STEPS.indexOf(draftReady ? "review" : activeStep);
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id ?? null;

  const updateAssistantMessage = (id: string, patch: Partial<IntakeChatMessage>) => {
    const next = messagesRef.current.map((m) => (m.id === id ? { ...m, ...patch } : m));
    messagesRef.current = next;
    onMessagesChange(next);
  };

  const triggerSmartAutoLocation = async (options?: {
    assistantMsgId?: string;
    force?: boolean;
    respectManualLocation?: boolean;
  }): Promise<GeoCoordinates | null> => {
    const force = Boolean(options?.force);
    const respectManual = options?.respectManualLocation ?? true;

    if (!force && geoCoords) {
      setAutoLocState("ready");
      return geoCoords;
    }

    if (options?.assistantMsgId) {
      updateAssistantMessage(options.assistantMsgId, { locationToolState: "requesting" });
    }
    setAutoLocState("detecting");

    const result = await detectCurrentLocationAdvanced();

    if (!result.ok) {
      setAutoLocState(result.reason === "denied" ? "denied" : "idle");
      if (options?.assistantMsgId) {
        updateAssistantMessage(options.assistantMsgId, {
          locationToolState:
            result.reason === "unsupported" || result.reason === "insecure"
              ? "unavailable"
              : "denied",
        });
      }
      return null;
    }

    onGeoCoordsChange(result.coordinates);
    setAutoLocState("ready");

    if (force || (!respectManual && !draft.location.trim()) || (!manualFields.location && !draft.location.trim())) {
      onManualFieldChange("location", result.address);
    }
    if (result.landmark && (force || (!manualFields.landmark && !draft.landmark.trim()))) {
      onManualFieldChange("landmark", result.landmark);
    }
    if (result.nearestWard && (force || !manualFields.ward)) {
      onManualFieldChange("ward", result.nearestWard);
    }

    if (options?.assistantMsgId) {
      updateAssistantMessage(options.assistantMsgId, { locationToolState: "granted" });
    }
    return result.coordinates;
  };

  // Auto-trigger smart GPS + reverse-geocoding seamlessly when AI intake starts or progresses.
  useEffect(() => {
    if (geoCoords) {
      setAutoLocState("ready");
      return;
    }
    const shouldTrigger =
      messages.length > 0 ||
      activeStep === "location" ||
      activeStep === "review" ||
      draftReady;
    if (!shouldTrigger || aiAutoLocTriggeredRef.current) return;
    aiAutoLocTriggeredRef.current = true;

    void (async () => {
      const perm = await queryGeolocationPermission();
      if (perm === "denied") {
        setAutoLocState("denied");
        return;
      }
      await triggerSmartAutoLocation({ force: false, respectManualLocation: true });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, activeStep, draftReady, geoCoords]);

  const handleRequestLocationTool = (assistantMsgId: string, snapshotDraft: IntakeDraft, snapshotManual: ManualFieldsMap) => {
    if (geoCoords && snapshotDraft.location.trim()) return;
    void triggerSmartAutoLocation({
      assistantMsgId,
      force: false,
      respectManualLocation: Boolean(snapshotManual.location),
    });
  };

  const handleDirectAiSubmit = async (): Promise<void> => {
    setAiSubmitError(null);
    if (!user?.uid || !user?.email) {
      setAiSubmitError("Login required. Please sign in to submit a complaint.");
      return;
    }
    const userMessagesText = messages
      .filter((m) => m.role === "user" && !m.hiddenFromUi)
      .map((m) => m.content.trim())
      .filter(Boolean)
      .join(" ");

    const titleVal = (draft.title.trim() || userMessagesText.slice(0, 120)).trim();
    if (titleVal.length < 5) {
      setAiSubmitError("Please describe your issue first (at least 5 characters) before submitting.");
      return;
    }

    const categoryVal: ComplaintCategory =
      (draft.category as ComplaintCategory) || "Roads & Infrastructure";

    // Auto-build detailed description from AI draft + citizen conversation so Officer page always gets full details.
    const rawDesc = draft.description.trim() || userMessagesText || titleVal;
    const descParts = [
      rawDesc,
      draft.duration.trim() ? `Duration: ${draft.duration.trim()}.` : "",
      draft.impact.trim() ? `Impact: ${draft.impact.trim()}.` : "",
    ].filter(Boolean);
    let descVal = descParts.join(" ").trim();
    if (descVal.length < 20) {
      descVal = `Citizen reported via NextCiv AI Assistant: ${descVal}`;
    }

    setAiSubmitting(true);
    try {
      // Auto-trigger live GPS right before AI complaint submission if not already captured.
      let finalCoords = geoCoords;
      let finalLocation = draft.location.trim();
      let finalLandmark = draft.landmark.trim();
      let finalWard = draft.ward || WARD_OPTIONS[4];

      if (!finalCoords) {
        const perm = await queryGeolocationPermission();
        if (perm !== "denied") {
          const live = await detectCurrentLocationAdvanced();
          if (live.ok) {
            finalCoords = live.coordinates;
            onGeoCoordsChange(live.coordinates);
            setAutoLocState("ready");
            if (!finalLocation) {
              finalLocation = live.address;
              onManualFieldChange("location", live.address);
            }
            if (!finalLandmark && live.landmark) {
              finalLandmark = live.landmark;
              onManualFieldChange("landmark", live.landmark);
            }
            if (live.nearestWard) {
              finalWard = live.nearestWard;
            } else if (live.area) {
              finalWard = live.area;
            }
          }
        }
      }

      if (finalLocation.length < 4) {
        setAiSubmitError(
          "Location is required. Click 'Use Current Location' or edit Location in Draft Preview.",
        );
        return;
      }

      const fallbackCoords = WARD_COORDINATES[finalWard] ?? { lat: 19.076, lng: 72.8777 };
      const coordsToSave = finalCoords ?? fallbackCoords;
      const submittedAtIso = new Date().toISOString();
      const evidence: EvidencePreview[] = files.map((file) => {
        const verdict = file.metadata?.aiAnalysis?.verdict;
        const note =
          verdict === "AI_GENERATED"
            ? `AI-generated image flagged (${file.metadata?.aiAnalysis?.confidence ?? 90}% confidence).`
            : "Attached during NextCiv AI complaint submission.";
        return {
          id: file.id,
          fileName: file.name,
          kind: file.type.startsWith("image/") ? "Photo" : "Document",
          sizeLabel: formatFileSize(file.size),
          note,
          mimeType: file.type || file.metadata?.mimeType,
          previewDataUrl: file.previewDataUrl,
          metadata: {
            ...(file.metadata ?? {}),
            mimeType: file.type || file.metadata?.mimeType,
            fileSizeBytes: file.size,
            uploadedAtIso: submittedAtIso,
            uploadLocation: {
              address: finalLocation.trim() || undefined,
              ward: finalWard || undefined,
              lat: coordsToSave.lat,
              lng: coordsToSave.lng,
            },
          },
        };
      });

      const saved = await createComplaintViaApi({
        title: titleVal,
        category: categoryVal,
        categoryId: draft.categoryId || undefined,
        priority: draft.priority,
        description: descVal,
        ward: finalWard,
        taluka: draft.taluka || undefined,
        location: finalLocation,
        landmark: finalLandmark,
        coordinates: { lat: coordsToSave.lat, lng: coordsToSave.lng },
        evidence,
        submittedByUid: user?.uid ?? undefined,
        submittedByName: user?.displayName ?? undefined,
        submittedByEmail: user?.email ?? undefined,
      });

      setConfirmOpen(false);
      setCopiedAiTicket(false);
      setAiSubmittedRecord(saved);
    } catch (err) {
      setAiSubmitError(
        err instanceof Error ? err.message : "Failed to submit complaint to PostgreSQL.",
      );
    } finally {
      setAiSubmitting(false);
    }
  };

  const applyOfflineEmergencyCheck = (text: string): PolicyAssessment | null => {
    const kinds = detectEmergencyKindsFromText(text);
    if (kinds.length === 0) return null;
    const emergencyPolicy: PolicyAssessment = {
      emergency: true,
      emergencyCategories: kinds,
      emergencyMessage: EMERGENCY_COPY[chatLocale],
      needsHumanReview: true,
      reviewReasons: kinds.map((k) => `emergency_${k}` as PolicyAssessment["reviewReasons"][number]),
      minimumPriority: "Critical",
      canRejectOrClose: false,
    };
    onPolicyChange(emergencyPolicy);
    return emergencyPolicy;
  };

  const captureSnapshot = (): IntakeTurnSnapshot => ({
    draft: { ...draft },
    manualFields: { ...manualFields },
    pendingSuggestions: { ...pendingSuggestions },
    activeStep,
    skippedSteps: [...skippedSteps],
    questionCount,
    draftReady,
    policy,
    confidence,
  });

  const executeChatTurn = async (params: {
    conversation: IntakeChatMessage[];
    snapshotBefore: IntakeTurnSnapshot;
    triggerTextForSafety: string;
    clearInput: boolean;
    imagesForTurn?: Array<{
      name: string;
      mimeType: "image/jpeg" | "image/jpg" | "image/png" | "image/webp";
      dataUrl: string;
      aiVerdict?: string;
    }>;
  }) => {
    const { conversation, snapshotBefore, triggerTextForSafety, clearInput, imagesForTurn } = params;
    if (inFlightRef.current || streaming) return;
    inFlightRef.current = true;

    setErrorMsg(null);
    setStoppedNotice(false);
    setTranscriptNotice(false);
    recorder.clearError();
    tts.stop();
    if (clearInput) setInput("");

    if (triggerTextForSafety) {
      applyOfflineEmergencyCheck(triggerTextForSafety);
    }

    messagesRef.current = conversation;
    onMessagesChange(conversation);
    setStreaming(true);
    setStreamingText("");

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let locationToolRequested = false;

    try {
      const sanitizedMessages = conversation
        .map((m) => ({
          role: m.role,
          content: m.content.trim().slice(0, INTAKE_LIMITS.maxMessageChars),
        }))
        .filter((m) => m.content.length > 0)
        .slice(-INTAKE_LIMITS.maxMessagesPerRequest);

      const response = await fetch("/api/intake/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          locale: chatLocale,
          messages: sanitizedMessages,
          currentDraft: sanitizeDraftForRequest(snapshotBefore.draft),
          manualFields: (Object.keys(snapshotBefore.manualFields) as IntakeFieldKey[]).filter(
            (k) => snapshotBefore.manualFields[k],
          ),
          questionCount: Math.min(snapshotBefore.questionCount, MAX_AI_QUESTIONS),
          locationAlreadyShared: Boolean(geoCoords || snapshotBefore.draft.location.trim()),
          attachedFileCount: Math.min(files.length, MAX_UPLOAD_FILES),
          ...(imagesForTurn && imagesForTurn.length > 0 ? { images: imagesForTurn.slice(0, 4) } : {}),
        }),
      });

      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok || !contentType.includes("application/x-ndjson")) {
        let errorPayload: Partial<IntakeStreamEvent> | null = null;
        try {
          errorPayload = (await response.json()) as IntakeStreamEvent;
        } catch {
          errorPayload = null;
        }
        if (errorPayload?.type === "error") {
          onPolicyChange(errorPayload.policy ?? snapshotBefore.policy);
          setErrorMsg(
            errorPayload.errorCode === "ai_not_configured"
              ? t("aiIntake.errNotConfigured")
              : errorPayload.errorCode === "rate_limited"
                ? t("aiIntake.errRateLimited")
                : t("aiIntake.errUnavailable"),
          );
        } else {
          setErrorMsg(t("aiIntake.errUnavailable"));
        }
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setErrorMsg(t("aiIntake.errUnavailable"));
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let event: IntakeStreamEvent;
          try {
            event = JSON.parse(line) as IntakeStreamEvent;
          } catch {
            continue;
          }

          if (event.type === "policy") {
            onPolicyChange(event.policy);
          } else if (event.type === "tool_call" && event.toolName === "request_location") {
            locationToolRequested = true;
          } else if (event.type === "partial") {
            const msg = event.assistantMessage?.trim() ?? "";
            const q = event.nextQuestion?.trim() ?? "";
            const combined = q && !msg.includes(q) ? [msg, q].filter(Boolean).join("\n\n") : msg;
            if (combined) setStreamingText(combined);
            if (event.activeStep) onActiveStepChange(event.activeStep);
          } else if (event.type === "done") {
            const data = event.data;
            const msg = data.assistantMessage.trim();
            const q = data.nextQuestion?.trim() ?? "";
            const fullText = q && !msg.includes(q) ? [msg, q].filter(Boolean).join("\n\n") : msg;
            const assistantMsg: IntakeChatMessage = {
              id: makeMessageId(),
              role: "assistant",
              content: fullText,
              quickReplies: data.quickReplies,
              step: data.activeStep,
              createdAt: new Date().toISOString(),
              snapshotBefore,
              feedback: null,
            };
            const finalConversation = [...conversation, assistantMsg];
            messagesRef.current = finalConversation;
            onMessagesChange(finalConversation);
            onSkippedStepsChange(data.skippedSteps);
            onActiveStepChange(data.readyForDraft ? "review" : data.activeStep);
            onDraftReadyChange(data.readyForDraft);
            if (data.nextQuestion && !data.readyForDraft) {
              onQuestionCountChange(Math.min(MAX_AI_QUESTIONS, snapshotBefore.questionCount + 1));
            }
            onApplyAiDraft(data.extractedDraft, event.policy, data.confidence);
            setStreamingText("");

            if (locationToolRequested || data.requestLocation) {
              handleRequestLocationTool(
                assistantMsg.id,
                snapshotBefore.draft,
                snapshotBefore.manualFields,
              );
            }
          } else if (event.type === "error") {
            onPolicyChange(event.policy);
            setErrorMsg(
              event.errorCode === "rate_limited"
                ? t("aiIntake.errRateLimited")
                : event.errorCode === "ai_not_configured"
                  ? t("aiIntake.errNotConfigured")
                  : t("aiIntake.errUnavailable"),
            );
            setStreamingText("");
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStreamingText("");
        return;
      }
      setErrorMsg(t("aiIntake.errUnavailable"));
      setStreamingText("");
    } finally {
      inFlightRef.current = false;
      setStreaming(false);
    }
  };

  const sendFreeTextTurn = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    const pendingNow = files.filter((f) => !sentFileIds.includes(f.id));
    if ((!trimmed && pendingNow.length === 0) || inFlightRef.current || streaming) return;

    const defaultPhotoPrompt: Record<Locale, string> = {
      en: "Please analyze the attached photo and help draft my complaint.",
      hi: "कृपया इस संलग्न फ़ोटो का विश्लेषण करें और मेरी शिकायत का ड्राफ्ट बनाने में मदद करें।",
      mr: "कृपया या जोडलेल्या फोटोचे विश्लेषण करा आणि माझी तक्रार तयार करण्यात मदत करा.",
    };
    const finalText = trimmed || defaultPhotoPrompt[chatLocale];

    // Ensure every pending image has a compressed previewDataUrl ready before calling /api/intake/chat.
    const resolvedPendingAttachments: IntakeChatAttachment[] = [];
    const dataUrlById = new Map<string, string>();

    for (const file of pendingNow) {
      if (!file.type.startsWith("image/")) continue;
      let dataUrl = file.previewDataUrl;
      if (!dataUrl) {
        const raw = rawFilesRef.current.get(file.id);
        if (raw) {
          const compressed = await createCompressedPreviewDataUrl(raw);
          if (compressed?.dataUrl) {
            dataUrl = compressed.dataUrl;
            onFilesChange((prev) =>
              prev.map((entry) =>
                entry.id === file.id ? { ...entry, previewDataUrl: dataUrl } : entry,
              ),
            );
          }
        }
      }
      if (dataUrl) {
        dataUrlById.set(file.id, dataUrl);
        resolvedPendingAttachments.push({
          id: file.id,
          name: file.name,
          mimeType: file.type,
          previewDataUrl: dataUrl,
          aiVerdict: file.metadata?.aiAnalysis?.verdict,
        });
      }
    }

    // Collect all image attachments for this complaint (newly sent + previously sent) so Gemini sees them.
    const imagesForTurn: Array<{
      name: string;
      mimeType: "image/jpeg" | "image/jpg" | "image/png" | "image/webp";
      dataUrl: string;
      aiVerdict?: string;
    }> = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const dataUrl = dataUrlById.get(file.id) ?? file.previewDataUrl;
      if (!dataUrl || !dataUrl.startsWith("data:image/")) continue;
      imagesForTurn.push({
        name: file.name,
        mimeType: "image/jpeg",
        dataUrl,
        aiVerdict: file.metadata?.aiAnalysis?.verdict,
      });
    }

    if (pendingNow.length > 0) {
      const newlySentIds = pendingNow.map((f) => f.id);
      setSentFileIds((prev) => Array.from(new Set([...prev, ...newlySentIds])));
    }

    const snapshot = captureSnapshot();
    // Lock any previously unanswered option list when user chooses to type free text.
    const lockedPrev = messages.map((m) =>
      m.role === "assistant" && m.quickReplies?.length && !m.optionsLocked
        ? { ...m, optionsLocked: true }
        : m,
    );
    const userMsg: IntakeChatMessage = {
      id: makeMessageId(),
      role: "user",
      content: finalText,
      ...(resolvedPendingAttachments.length > 0
        ? { attachments: resolvedPendingAttachments }
        : {}),
      createdAt: new Date().toISOString(),
    };
    void executeChatTurn({
      conversation: [...lockedPrev, userMsg],
      snapshotBefore: snapshot,
      triggerTextForSafety: finalText,
      clearInput: true,
      imagesForTurn: imagesForTurn.length > 0 ? imagesForTurn : undefined,
    });
  };

  const optionBusyRef = useRef<boolean>(false);

  const handleOptionSubmit = async (assistantMsgId: string) => {
    const optionText = draftSelections[assistantMsgId];
    if (!optionText || inFlightRef.current || streaming || optionBusyRef.current) return;
    optionBusyRef.current = true;

    try {
      const snapshot = captureSnapshot();
      const isUseCurrentLocation =
        optionText.toLowerCase().includes("current location") ||
        optionText.includes("वर्तमान लोकेशन") ||
        optionText.includes("सध्याचे ठिकाण");

      let resolvedOptionText = optionText;
      if (isUseCurrentLocation) {
        const detected = await detectCurrentLocationAdvanced();
        if (detected.ok) {
          onGeoCoordsChange(detected.coordinates);
          setAutoLocState("ready");
          onManualFieldChange("location", detected.address);
          if (detected.landmark) onManualFieldChange("landmark", detected.landmark);
          if (detected.nearestWard) onManualFieldChange("ward", detected.nearestWard);
          resolvedOptionText = detected.address;
          snapshot.draft = {
            ...snapshot.draft,
            location: detected.address,
            landmark: detected.landmark ?? snapshot.draft.landmark,
            ward: detected.nearestWard ?? snapshot.draft.ward,
          };
        }
      }

      // Mark choice inside the assistant message and lock that list — NO separate user bubble added.
      const lockedConversation = messagesRef.current.map((m) =>
        m.id === assistantMsgId
          ? { ...m, selectedOption: optionText, optionsLocked: true }
          : m.role === "assistant" && m.quickReplies?.length && !m.optionsLocked
            ? { ...m, optionsLocked: true }
            : m,
      );
      setDraftSelections((prev) => {
        const next = { ...prev };
        delete next[assistantMsgId];
        return next;
      });
      const hiddenTurn: IntakeChatMessage = {
        id: makeMessageId(),
        role: "user",
        content: resolvedOptionText,
        hiddenFromUi: true,
        createdAt: new Date().toISOString(),
      };
      void executeChatTurn({
        conversation: [...lockedConversation, hiddenTurn],
        snapshotBefore: snapshot,
        triggerTextForSafety: resolvedOptionText,
        clearInput: false,
      });
    } finally {
      optionBusyRef.current = false;
    }
  };

  const handleRegenerate = (assistantMsgId: string) => {
    if (inFlightRef.current || streaming) return;
    const idx = messages.findIndex((m) => m.id === assistantMsgId);
    if (idx < 0) return;
    const target = messages[idx];
    if (!target.snapshotBefore) return;

    // Restore pre-turn draft & question count so regenerate never asks duplicate questions or corrupts draft.
    const snapshot = target.snapshotBefore;
    onRestoreSnapshot(snapshot);
    const priorConversation = messages.slice(0, idx);
    void executeChatTurn({
      conversation: priorConversation,
      snapshotBefore: snapshot,
      triggerTextForSafety: "",
      clearInput: false,
    });
  };

  const handleStop = (): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setStreaming(false);
    setStreamingText("");
    setStoppedNotice(true);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    sendFreeTextTurn(input);
  };

  const handleEditMessage = (index: number): void => {
    if (streaming) return;
    const target = messages[index];
    if (!target || target.role !== "user") return;
    setErrorMsg(null);
    const assistantAfter = messages[index + 1];
    if (assistantAfter?.snapshotBefore) {
      onRestoreSnapshot(assistantAfter.snapshotBefore);
    } else {
      onDraftReadyChange(false);
    }
    const kept = messages.slice(0, index);
    messagesRef.current = kept;
    onMessagesChange(kept);
    setInput(target.content);
  };

  const processIncomingFiles = (picked: File[]): void => {
    setFileError(null);
    if (picked.length === 0) return;

    const remainingSlots = MAX_UPLOAD_FILES - files.length;
    if (remainingSlots <= 0) {
      setFileError(t("aiIntake.fileErrMaxCount"));
      return;
    }

    const acceptedPairs: Array<{ item: SelectedEvidenceFile; raw: File }> = [];
    for (const file of picked.slice(0, remainingSlots)) {
      if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
        setFileError(t("aiIntake.fileErrType"));
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setFileError(t("aiIntake.fileErrSize"));
        continue;
      }
      const isImage = file.type.startsWith("image/");
      const id = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      acceptedPairs.push({
        raw: file,
        item: {
          id,
          name: file.name,
          type: file.type,
          size: file.size,
          previewUrl: isImage ? URL.createObjectURL(file) : undefined,
          analyzing: isImage,
        },
      });
    }
    if (picked.length > remainingSlots) {
      setFileError(t("aiIntake.fileErrMaxCount"));
    }
    if (acceptedPairs.length > 0) {
      const nextItems = acceptedPairs.map((pair) => pair.item);
      for (const { item, raw } of acceptedPairs) {
        rawFilesRef.current.set(item.id, raw);
      }
      onFilesChange((prev) => [...prev, ...nextItems].slice(0, MAX_UPLOAD_FILES));

      for (const { item, raw } of acceptedPairs) {
        // Generate compressed JPEG preview immediately (~30ms) so sending to AI works instantly.
        if (raw.type.startsWith("image/")) {
          void createCompressedPreviewDataUrl(raw).then((compressed) => {
            if (!compressed?.dataUrl) return;
            onFilesChange((prev) =>
              prev.map((entry) =>
                entry.id === item.id && !entry.previewDataUrl
                  ? { ...entry, previewDataUrl: compressed.dataUrl }
                  : entry,
              ),
            );
          });
        }

        void analyzeEvidenceFileOnClient(raw).then(({ previewDataUrl, metadata }) => {
          onFilesChange((prev) =>
            prev.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    previewDataUrl: previewDataUrl ?? entry.previewDataUrl,
                    metadata,
                    analyzing: false,
                  }
                : entry,
            ),
          );
        });
      }
    }
  };

  const handleAttachChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    processIncomingFiles(picked);
  };

  const removeAttachedFile = (id: string) => {
    rawFilesRef.current.delete(id);
    setSentFileIds((prev) => prev.filter((item) => item !== id));
    onFilesChange((prev) => prev.filter((f) => f.id !== id));
    setFileError(null);
  };

  const uniqueReasons = policy
    ? Array.from(
        new Set(policy.reviewReasons.map((r) => REASON_LABEL_KEY[r] ?? "aiIntake.reasonSensitive")),
      )
    : [];

  const pendingKeys = (Object.keys(pendingSuggestions) as IntakeFieldKey[]).filter((k) =>
    Boolean(pendingSuggestions[k]),
  );

  const starterChips = [
    t("aiIntake.starter1"),
    t("aiIntake.starter2"),
    t("aiIntake.starter3"),
    t("aiIntake.starter4"),
  ];

  const getPolicyCategoryLabel = (categoryId: string): string => {
    const found = policyOptions.categories.find((c) => c.categoryId === categoryId);
    return found
      ? localizePolicySubcategory(found.categoryId, found.subcategory, siteLocale)
      : "";
  };

  const draftSummaryFields: Array<{ key: IntakeFieldKey; label: string; value: string }> = [
    { key: "title", label: t("submit.titleLabel"), value: draft.title },
    {
      key: "category",
      label: t("submit.categoryLabel"),
      value: draft.category ? tCategory(draft.category) : "",
    },
    ...(policyOptions.categories.length > 0 || draft.categoryId
      ? [
          {
            key: "categoryId" as IntakeFieldKey,
            label: t("submit.policyCategoryLabel"),
            value: draft.categoryId ? getPolicyCategoryLabel(draft.categoryId) : "",
          },
        ]
      : []),
    { key: "priority", label: t("complaints.colPriority"), value: tPriority(draft.priority) },
    {
      key: "taluka",
      label: t("submit.talukaLabel"),
      value: localizeTaluka(draft.taluka, siteLocale),
    },
    { key: "location", label: t("track.locationLabel"), value: draft.location },
  ];
  if (draft.duration.trim()) {
    draftSummaryFields.push({
      key: "duration",
      label: t("aiIntake.fieldDuration"),
      value: draft.duration,
    });
  }
  if (draft.impact.trim()) {
    draftSummaryFields.push({
      key: "impact",
      label: t("aiIntake.fieldImpact"),
      value: draft.impact,
    });
  }

  const renderInlineEditor = (key: IntakeFieldKey) => {
    const baseClass =
      "mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-fg focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

    if (key === "category") {
      return (
        <select
          value={draft.category}
          onChange={(e) => onManualFieldChange("category", e.target.value as ComplaintCategory | "")}
          className={baseClass}
          aria-label={t("submit.categoryLabel")}
        >
          <option value="">{t("submit.categoryPlaceholder")}</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {tCategory(c)}
            </option>
          ))}
        </select>
      );
    }
    if (key === "priority") {
      return (
        <select
          value={draft.priority}
          onChange={(e) => onManualFieldChange("priority", e.target.value as ComplaintPriority)}
          className={baseClass}
          aria-label={t("complaints.colPriority")}
        >
          <option value="Low">{tPriority("Low")}</option>
          <option value="Medium">{tPriority("Medium")}</option>
          <option value="High">{tPriority("High")}</option>
          <option value="Critical">{tPriority("Critical")}</option>
        </select>
      );
    }
    if (key === "categoryId") {
      const grouped = policyOptions.categories.reduce<
        Record<string, PolicyOptionsPayload["categories"]>
      >((acc, item) => {
        if (!acc[item.category]) acc[item.category] = [];
        acc[item.category].push(item);
        return acc;
      }, {});
      return (
        <select
          value={draft.categoryId}
          onChange={(e) => {
            const nextId = e.target.value;
            onManualFieldChange("categoryId", nextId);
            const matched = policyOptions.categories.find((c) => c.categoryId === nextId);
            if (matched?.uiCategory) {
              onManualFieldChange("category", matched.uiCategory);
            }
          }}
          className={baseClass}
          aria-label={t("submit.policyCategoryLabel")}
        >
          <option value="">{t("submit.policyCategoryPlaceholder")}</option>
          {Object.entries(grouped).map(([group, items]) => (
            <optgroup key={group} label={localizePolicyCategoryGroup(group, siteLocale)}>
              {items.map((item) => (
                <option key={item.categoryId} value={item.categoryId}>
                  {localizePolicySubcategory(item.categoryId, item.subcategory, siteLocale)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      );
    }
    if (key === "taluka") {
      return (
        <select
          value={draft.taluka}
          onChange={(e) => onManualFieldChange("taluka", e.target.value)}
          className={baseClass}
          aria-label={t("submit.talukaLabel")}
        >
          <option value="">{t("submit.talukaPlaceholder")}</option>
          {policyOptions.talukas.map((tal) => (
            <option key={tal} value={tal}>
              {localizeTaluka(tal, siteLocale)}
            </option>
          ))}
        </select>
      );
    }
    if (key === "ward") {
      return (
        <select
          value={draft.ward}
          onChange={(e) => onManualFieldChange("ward", e.target.value)}
          className={baseClass}
          aria-label={t("complaints.ward")}
        >
          {WARD_OPTIONS.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      );
    }
    if (key === "description") {
      return (
        <textarea
          rows={3}
          value={draft.description}
          onChange={(e) => onManualFieldChange("description", e.target.value)}
          className={baseClass}
          aria-label={t("submit.descLabel")}
        />
      );
    }
    return (
      <input
        type="text"
        value={draft[key]}
        onChange={(e) => onManualFieldChange(key, e.target.value)}
        className={baseClass}
      />
    );
  };

  const renderLocationStatus = (state?: LocationToolState) => {
    if (!state) return null;
    if (state === "requesting") {
      return (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-info-soft px-2.5 py-1.5 text-[11px] font-medium text-info-text">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          {t("aiIntake.locToolRequesting")}
        </p>
      );
    }
    if (state === "granted") {
      return (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[11px] font-medium text-accent-text">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t("aiIntake.locToolGranted")}
        </p>
      );
    }
    return (
      <p className="mt-2 inline-flex items-start gap-1.5 rounded-lg bg-warning-soft px-2.5 py-1.5 text-[11px] font-medium text-warning-text">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t("aiIntake.locToolDenied")}
      </p>
    );
  };

  return (
    <div className="space-y-5">
      {policy?.emergency && policy.emergencyMessage && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-danger-ring bg-danger-soft p-4 text-danger-text sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 text-sm">
              <p className="font-bold">{t("aiIntake.emergencyHeading")}</p>
              <p className="mt-0.5 text-xs leading-relaxed">{policy.emergencyMessage}</p>
            </div>
          </div>
          <a
            href={`tel:${EMERGENCY_NUMBER}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-danger-solid px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            {t("aiIntake.callEmergency")}
          </a>
        </div>
      )}

      {/* Progress step circles */}
      <section
        aria-label={t("aiIntake.progressAria")}
        className="rounded-2xl border border-border-subtle bg-surface px-2.5 py-3.5 shadow-card sm:px-6 sm:py-4"
      >
        <ol className="flex items-start justify-between gap-0.5 sm:gap-1">
          {STEPS.map((step, index) => {
            const isSkipped =
              (step === "duration" || step === "impact") && skippedSteps.includes(step);
            const isCurrent = step === (draftReady ? "review" : activeStep);
            const isCompleted = index < activeStepIndex && !isSkipped;

            return (
              <li
                key={step}
                className="relative flex min-w-0 flex-1 flex-col items-center text-center"
              >
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-[-50%] right-[50%] top-3.5 h-0.5 -translate-y-1/2 sm:top-4",
                      index <= activeStepIndex ? "bg-brand-500" : "bg-border-subtle",
                    )}
                  />
                )}
                <span
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "relative z-10 flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold transition-colors sm:h-8 sm:w-8 sm:text-xs",
                    isCompleted
                      ? "border-brand-600 bg-brand-600 text-white"
                      : isCurrent
                        ? "border-brand-600 bg-accent-soft text-accent-text ring-2 ring-brand-500/25"
                        : isSkipped
                          ? "border-dashed border-border-strong bg-surface-elevated text-fg-muted"
                          : "border-border-subtle bg-surface-elevated text-fg-muted",
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  ) : isSkipped ? (
                    "–"
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    "mt-1.5 w-full truncate text-[10px] font-medium sm:text-xs",
                    isCurrent
                      ? "text-accent-text"
                      : isSkipped
                        ? "text-fg-muted line-through"
                        : "text-fg-secondary",
                  )}
                >
                  {t(STEP_LABEL_KEY[step])}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Main guided chat column */}
        <section
          ref={chatSectionRef}
          className="relative flex min-h-[660px] flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card sm:min-h-[760px] lg:min-h-[820px] xl:col-span-2"
        >
          <div className="flex items-center justify-between gap-2.5 border-b border-border-subtle px-4 py-3.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setHistoryOpen((open) => !open)}
                aria-expanded={historyOpen}
                aria-label="Chat History"
                title="Chat History"
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-elevated text-fg-secondary transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-brand-500"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
                {chatSessions.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white ring-2 ring-surface">
                    {chatSessions.length}
                  </span>
                )}
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-fg sm:text-base">
                  NextCiv AI Assistant
                </h2>
                <p className="truncate text-[11px] text-fg-muted">
                  {t("aiIntake.questionCounter", {
                    current: Math.min(questionCount, MAX_AI_QUESTIONS),
                    max: MAX_AI_QUESTIONS,
                  })}
                </p>
              </div>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                disabled={streaming}
                onClick={() => {
                  onStartOver();
                  setHistoryOpen(false);
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-normal text-fg-secondary transition-colors hover:bg-[#efefef] hover:text-fg dark:hover:bg-surface-elevated disabled:opacity-50"
                title="New chat"
              >
                <SquarePen className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">New chat</span>
              </button>
            )}
          </div>

          {/* Chat History Drawer (ChatGPT-style minimal sidebar, resizable, editable names) */}
          {historyOpen && (
            <div className={cn("absolute inset-0 z-20 flex", resizingHistory && "select-none")}>
              <div
                style={{ width: `${historyWidth}px` }}
                className="relative flex h-full max-w-[85%] shrink-0 flex-col border-r border-border-subtle bg-[#f9f9f9] shadow-elevated dark:bg-[#21252b]"
              >
                {/* Top row: Brand title + Search + Sidebar close icon */}
                <div className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3.5">
                  <p className="truncate pl-1 font-serif text-[16px] font-bold tracking-[-0.02em] text-[#0d0d0d] dark:text-[#ececf1]">
                    NextCiv AI
                  </p>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHistorySearchOpen((open) => {
                          if (open) setHistoryQuery("");
                          return !open;
                        });
                      }}
                      aria-label="Search chats"
                      title="Search chats"
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg text-[#5d5d5d] transition-colors hover:bg-[#ececec] hover:text-[#0d0d0d] dark:text-fg-muted dark:hover:bg-surface-elevated dark:hover:text-fg",
                        historySearchOpen && "bg-[#ececec] text-[#0d0d0d] dark:bg-surface-elevated dark:text-fg",
                      )}
                    >
                      <Search className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingSessionId(null);
                        setHistoryOpen(false);
                      }}
                      aria-label="Close sidebar"
                      title="Close sidebar"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5d5d5d] transition-colors hover:bg-[#ececec] hover:text-[#0d0d0d] dark:text-fg-muted dark:hover:bg-surface-elevated dark:hover:text-fg"
                    >
                      <PanelLeft className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* ChatGPT-style neutral New chat row */}
                <div className="px-2.5 pb-2 pt-1">
                  <button
                    type="button"
                    disabled={streaming}
                    onClick={() => {
                      onStartOver();
                      setHistoryOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[14px] font-normal text-[#0d0d0d] transition-colors hover:bg-[#ececec] dark:text-[#ececf1] dark:hover:bg-surface-elevated disabled:opacity-50"
                  >
                    <SquarePen
                      className="h-[18px] w-[18px] shrink-0 stroke-[1.75] text-[#2d2d2d] dark:text-[#d1d5db]"
                      aria-hidden="true"
                    />
                    <span>New chat</span>
                  </button>

                  {historySearchOpen && (
                    <div className="relative mt-2">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        autoFocus
                        value={historyQuery}
                        onChange={(e) => setHistoryQuery(e.target.value)}
                        placeholder="Search chat history..."
                        aria-label="Search chat history"
                        className="h-8 w-full rounded-lg border border-border-subtle bg-surface pl-8 pr-2.5 text-xs text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto px-2.5 pb-3 pt-1">
                  <p className="px-2.5 pb-1.5 text-[11px] font-medium text-fg-muted">
                    Your chats
                  </p>
                  {loadingHistory ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-xs text-fg-muted">
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Loading chats...
                    </div>
                  ) : (() => {
                    const q = historyQuery.trim().toLowerCase();
                    const filteredSessions = q
                      ? chatSessions.filter((s) => s.title.toLowerCase().includes(q))
                      : chatSessions;

                    if (filteredSessions.length === 0) {
                      return (
                        <div className="px-3 py-10 text-center text-xs text-fg-muted">
                          <MessageSquare
                            className="mx-auto mb-2 h-6 w-6 opacity-45"
                            aria-hidden="true"
                          />
                          <p className="font-medium text-fg-secondary">
                            {q ? "No matching chats" : "No saved chats yet"}
                          </p>
                          {!q && (
                            <p className="mt-1">
                              Your conversations save automatically in PostgreSQL.
                            </p>
                          )}
                        </div>
                      );
                    }

                    return (
                      <ul className="space-y-0.5">
                        {filteredSessions.map((session) => {
                          const isActive = session.id === activeSessionId;
                          const isRenaming = renamingSessionId === session.id;
                          const visibleMsgCount = session.messages.filter(
                            (m) => !m.hiddenFromUi,
                          ).length;
                          const dateLabel = new Date(
                            session.updatedAt || session.createdAt,
                          ).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                          });
                          return (
                            <li
                              key={session.id}
                              className={cn(
                                "group flex items-center gap-1 rounded-xl px-2.5 py-2 transition-colors",
                                isActive
                                  ? "bg-[#e8e8e8] text-[#0d0d0d] dark:bg-surface-elevated dark:text-fg"
                                  : "text-[#2d2d2d] hover:bg-[#efefef] dark:text-fg-secondary dark:hover:bg-surface-elevated/70",
                              )}
                            >
                              {isRenaming ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    commitSessionRename(session.id);
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-1"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    maxLength={120}
                                    value={renameDraft}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Escape") {
                                        setRenamingSessionId(null);
                                        setRenameDraft("");
                                      }
                                    }}
                                    aria-label="Rename chat"
                                    className="h-7 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-[13px] font-normal text-fg focus:outline-none"
                                  />
                                  <button
                                    type="submit"
                                    aria-label="Save chat name"
                                    title="Save"
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0d0d0d] text-white hover:opacity-85 dark:bg-[#ececf1] dark:text-[#0d0d0d]"
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingSessionId(null);
                                      setRenameDraft("");
                                    }}
                                    aria-label="Cancel rename"
                                    title="Cancel"
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-surface hover:text-fg"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={streaming}
                                    onClick={() => {
                                      onSelectSession?.(session);
                                      setHistoryOpen(false);
                                    }}
                                    className="min-w-0 flex-1 text-left disabled:opacity-50"
                                  >
                                    <p className="truncate text-[13.5px] font-normal leading-snug text-[#0d0d0d] dark:text-[#ececf1]">
                                      {session.title}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-fg-muted">
                                      {visibleMsgCount} messages · {dateLabel}
                                    </p>
                                  </button>
                                  {onRenameSession && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingSessionId(session.id);
                                        setRenameDraft(session.title);
                                      }}
                                      aria-label={`Rename chat ${session.title}`}
                                      title="Rename chat"
                                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fg-muted opacity-0 transition-all hover:bg-surface hover:text-fg group-hover:opacity-100 focus:opacity-100 max-sm:opacity-75"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                  {onDeleteSession && (
                                    <button
                                      type="button"
                                      onClick={() => void onDeleteSession(session.id)}
                                      aria-label={`Delete chat ${session.title}`}
                                      title="Delete chat"
                                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fg-muted opacity-0 transition-all hover:bg-danger-soft hover:text-danger-text group-hover:opacity-100 focus:opacity-100 max-sm:opacity-75"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    );
                  })()}
                </div>

                {/* Drag-to-resize handle on right edge */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize chat history sidebar"
                  onPointerDown={startResizingHistory}
                  title="Drag to resize"
                  className={cn(
                    "absolute inset-y-0 -right-1 z-30 w-2 cursor-col-resize transition-colors",
                    resizingHistory ? "bg-border-strong/60" : "hover:bg-border-strong/35",
                  )}
                />
              </div>
              <button
                type="button"
                aria-label="Close chat history backdrop"
                onClick={() => {
                  setRenamingSessionId(null);
                  setHistoryOpen(false);
                }}
                className="flex-1 bg-black/20 backdrop-blur-[1px]"
              />
            </div>
          )}

          {/* Conversation thread */}
          <div className="min-h-[480px] flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:min-h-[580px] lg:min-h-[640px] sm:px-5">
            {messages.length === 0 && !streaming && (
              <div className="space-y-4">
                <div>
                  <div className="max-w-[95%] font-serif text-sm leading-relaxed text-fg sm:max-w-[88%]">
                    <p className="font-medium text-fg">{t("aiIntake.greeting")}</p>
                    <p className="mt-1 text-xs text-fg-secondary">{t("aiIntake.greetingHint")}</p>
                  </div>
                  <AiMessageActions
                    text={`${t("aiIntake.greeting")} ${t("aiIntake.greetingHint")}`}
                    isPlaying={tts.playingId === "greeting"}
                    isLoadingAudio={tts.loadingId === "greeting"}
                    usedFallback={tts.usedFallback}
                    onPlayToggle={() =>
                      void tts.play(
                        "greeting",
                        `${t("aiIntake.greeting")} ${t("aiIntake.greetingHint")}`,
                        chatLocale,
                      )
                    }
                  />
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-fg-muted">
                    {t("aiIntake.quickExamplesLabel")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {starterChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          setInput(chip);
                          textareaRef.current?.focus();
                        }}
                        className="min-h-10 rounded-full border border-border-strong bg-surface px-4 py-2 text-left text-xs font-medium text-fg transition-colors hover:border-brand-500 hover:bg-accent-soft hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {messages.map((msg, idx) => {
              if (msg.hiddenFromUi) return null;

              if (msg.role === "user") {
                const isCopied = copiedUserMsgId === msg.id;
                return (
                  <div key={msg.id} className="group flex flex-col items-end">
                    <div className="max-w-[88%] rounded-3xl bg-[#f4f4f4] px-4 py-2.5 text-[15px] font-normal leading-[1.6] tracking-[-0.005em] text-[#0d0d0d] dark:bg-[#2f343f] dark:text-[#ececf1] sm:max-w-[75%]">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-2">
                          {msg.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="overflow-hidden rounded-xl border border-border-subtle bg-surface"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={att.previewDataUrl}
                                alt={att.name}
                                className="max-h-44 max-w-[220px] object-cover"
                              />
                              <p className="max-w-[220px] truncate px-2 py-1 text-[10px] font-medium text-fg-muted">
                                {att.name}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="whitespace-pre-line break-words">{msg.content}</p>
                    </div>
                    <div className="mt-1.5 flex items-center justify-end gap-1 pr-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(msg.content).then(() => {
                            setCopiedUserMsgId(msg.id);
                            setTimeout(() => {
                              setCopiedUserMsgId((curr) => (curr === msg.id ? null : curr));
                            }, 1800);
                          });
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-elevated hover:text-fg"
                        aria-label={isCopied ? "Copied" : "Copy message"}
                        title={isCopied ? "Copied" : "Copy"}
                      >
                        {isCopied ? (
                          <Check className="h-4 w-4 text-accent-text" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={streaming}
                        onClick={() => handleEditMessage(idx)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-elevated hover:text-fg disabled:opacity-50"
                        aria-label={t("aiIntake.editBtn")}
                        title={t("aiIntake.editBtn")}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              }

              const wardSet = new Set<string>(WARD_OPTIONS as readonly string[]);
              const rawOptions = (msg.quickReplies ?? []).filter(
                (opt) => !wardSet.has(opt) && !/^ward\s+\d+/i.test(opt.trim()),
              );
              const displayOptions =
                rawOptions.length > 0
                  ? rawOptions
                  : msg.step === "location" || msg.locationToolState
                    ? ["Use Current Location"]
                    : [];
              const hasOptions = displayOptions.length > 0;
              const isLocked = Boolean(msg.optionsLocked || msg.selectedOption || streaming);
              const isLatestAssistant = msg.id === lastAssistantId;
              const activeChoice = msg.selectedOption ?? draftSelections[msg.id] ?? "";

              return (
                <div key={msg.id} className="flex flex-col items-start">
                  {/* Flat assistant reply text — no bubble or box */}
                  <div className="w-full max-w-[96%] text-sm leading-relaxed text-fg sm:max-w-[88%]">
                    <p className="whitespace-pre-line font-serif">{msg.content}</p>

                    {renderLocationStatus(msg.locationToolState)}

                    {hasOptions && (
                      <div className="mt-3 space-y-2.5">
                        <div
                          role="radiogroup"
                          aria-label={t("aiIntake.quickRepliesAria")}
                          className="space-y-1.5"
                        >
                          {displayOptions.slice(0, 4).map((option) => {
                            const selected = activeChoice === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                disabled={isLocked}
                                onClick={() =>
                                  setDraftSelections((prev) => ({ ...prev, [msg.id]: option }))
                                }
                                className={cn(
                                  "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm",
                                  selected
                                    ? "border-brand-600 bg-accent-soft text-accent-text"
                                    : isLocked
                                      ? "cursor-default border-border-subtle bg-surface-elevated/50 text-fg-muted opacity-75"
                                      : "border-border-subtle bg-surface text-fg hover:border-brand-500 hover:bg-accent-soft/50",
                                )}
                              >
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                    selected
                                      ? "border-brand-600 bg-brand-600"
                                      : "border-border-strong bg-surface",
                                  )}
                                >
                                  {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                                </span>
                                <span className="min-w-0 flex-1">{option}</span>
                              </button>
                            );
                          })}
                        </div>

                        {!isLocked && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={!draftSelections[msg.id]}
                            onClick={() => void handleOptionSubmit(msg.id)}
                          >
                            {t("aiIntake.submitOptionBtn")}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {tts.failedId === msg.id && (
                    <p className="mt-1 text-[11px] text-warning-text">
                      {t("aiIntake.ttsErrAllFailed")}
                    </p>
                  )}

                  <AiMessageActions
                    text={msg.content}
                    isPlaying={tts.playingId === msg.id}
                    isLoadingAudio={tts.loadingId === msg.id}
                    usedFallback={tts.usedFallback}
                    feedback={msg.feedback ?? null}
                    canRegenerate={isLatestAssistant && Boolean(msg.snapshotBefore)}
                    disabled={streaming}
                    onPlayToggle={() => void tts.play(msg.id, msg.content, chatLocale)}
                    onFeedback={(next) => {
                      updateAssistantMessage(msg.id, { feedback: next });
                      if (next) showFeedbackToast();
                    }}
                    onRegenerate={() => handleRegenerate(msg.id)}
                  />
                </div>
              );
            })}

            {streaming && (
              <div className="flex justify-start" aria-live="polite">
                {streamingText ? (
                  <div className="max-w-[96%] text-sm leading-relaxed text-fg sm:max-w-[88%]">
                    <p className="whitespace-pre-line font-serif">{streamingText}</p>
                    <span className="mt-1.5 inline-flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-600 dark:bg-brand-400 [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-600 dark:bg-brand-400 [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-600 dark:bg-brand-400" />
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 py-2" aria-label={t("aiIntake.thinking")}>
                    <span className="h-2.5 w-2.5 animate-bounce rounded-full bg-brand-600 dark:bg-brand-400 [animation-delay:-0.3s]" />
                    <span className="h-2.5 w-2.5 animate-bounce rounded-full bg-brand-500 dark:bg-brand-300 [animation-delay:-0.15s]" />
                    <span className="h-2.5 w-2.5 animate-bounce rounded-full bg-brand-400 dark:bg-brand-200" />
                  </div>
                )}
              </div>
            )}

            {stoppedNotice && !streaming && (
              <p className="text-center text-xs text-fg-muted" aria-live="polite">
                {t("aiIntake.stoppedNotice")}
              </p>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-2xl border border-warning-ring bg-warning-soft p-4 text-xs text-warning-text sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="leading-relaxed">{errorMsg}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={onSwitchToManual}>
                  <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("aiIntake.fallbackManualBtn")}
                </Button>
              </div>
            )}

            <div ref={endOfChatRef} />
          </div>

          {pendingKeys.length > 0 && (
            <div className="border-t border-border-subtle bg-info-soft/50 px-4 py-3 sm:px-5">
              <p className="text-xs font-semibold text-info-text">
                {t("aiIntake.pendingSuggestionsTitle")}
              </p>
              <ul className="mt-2 space-y-2">
                {pendingKeys.map((key) => {
                  const raw = pendingSuggestions[key]!;
                  const display =
                    key === "category"
                      ? tCategory(raw as ComplaintCategory)
                      : key === "categoryId"
                        ? getPolicyCategoryLabel(raw) || t("submit.policyCategoryPlaceholder")
                        : key === "taluka"
                          ? localizeTaluka(raw, siteLocale)
                          : key === "priority"
                            ? tPriority(raw as ComplaintPriority)
                            : raw;
                  const fieldLabel =
                    key === "categoryId"
                      ? t("submit.policyCategoryLabel")
                      : key === "taluka"
                        ? t("submit.talukaLabel")
                        : key === "category"
                          ? t("submit.categoryLabel")
                          : key;
                  return (
                    <li
                      key={key}
                      className="flex flex-col gap-2 rounded-xl border border-info-ring bg-surface p-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0 text-fg-secondary">
                        <strong className="text-fg">{fieldLabel}:</strong> {display}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDismissSuggestion(key)}
                          className="rounded-lg border border-border-subtle px-2.5 py-1 font-medium text-fg-secondary hover:bg-surface-elevated"
                        >
                          {t("aiIntake.keepMine")}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAcceptSuggestion(key)}
                          className="rounded-lg bg-info-solid px-2.5 py-1 font-semibold text-white hover:opacity-90"
                        >
                          {t("aiIntake.useSuggestion")}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Unified single rounded composer box */}
          <form onSubmit={handleSubmit} className="border-t border-border-subtle p-3 sm:p-4">
            {recorder.errorCode && (
              <div
                role="alert"
                className="mb-2.5 flex items-start justify-between gap-2 rounded-xl border border-warning-ring bg-warning-soft px-3 py-2 text-xs text-warning-text"
              >
                <p className="leading-relaxed">{t(STT_ERROR_KEY[recorder.errorCode])}</p>
                <button
                  type="button"
                  onClick={recorder.clearError}
                  aria-label={t("aiIntake.transcriptDismissAria")}
                  className="rounded p-0.5 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {fileError && (
              <div
                role="alert"
                className="mb-2.5 flex items-start justify-between gap-2 rounded-xl border border-warning-ring bg-warning-soft px-3 py-2 text-xs text-warning-text"
              >
                <p>{fileError}</p>
                <button
                  type="button"
                  onClick={() => setFileError(null)}
                  aria-label={t("aiIntake.transcriptDismissAria")}
                  className="rounded p-0.5 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              onChange={handleAttachChange}
              className="sr-only"
              tabIndex={-1}
            />

            <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated transition-colors focus-within:border-brand-500 focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand-500/20">
              {/* Unsent photo/file previews inside the composer box — sent to AI Vision on submit */}
              {pendingComposerFiles.length > 0 && (
                <div className="flex flex-wrap gap-2 border-b border-border-subtle/70 px-3 pb-2 pt-2.5">
                  {pendingComposerFiles.map((file) => (
                    <div
                      key={file.id}
                      className="group relative flex items-center gap-2 rounded-xl border border-border-subtle bg-surface p-1.5 pr-7"
                    >
                      {file.previewUrl || file.previewDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={file.previewUrl || file.previewDataUrl}
                          alt={file.name}
                          className="h-10 w-10 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-info-soft text-info-text">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                      <div className="max-w-32 min-w-0">
                        <p className="truncate text-[11px] font-medium text-fg">{file.name}</p>
                        <p className="text-[10px] text-fg-muted">
                          {formatFileSize(file.size)}
                          {file.type.startsWith("image/") ? " · Ready for AI" : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachedFile(file.id)}
                        aria-label={t("submit.removeFileAria", { name: file.name })}
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-surface-elevated text-fg-muted hover:bg-danger-soft hover:text-danger-text"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {transcriptNotice && recorder.status === "idle" && (
                <div className="flex items-center justify-between gap-2 border-b border-border-subtle/70 bg-accent-soft/60 px-3.5 py-1.5 text-[11px] font-medium text-accent-text">
                  <span>{t("aiIntake.transcriptNotice")}</span>
                  <button
                    type="button"
                    onClick={() => setTranscriptNotice(false)}
                    aria-label={t("aiIntake.transcriptDismissAria")}
                    className="rounded p-0.5 hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {recorder.status === "recording" ? (
                /* Live animated waveform inside the composer box (Cancel + Done, no audio player) */
                <div className="flex items-center gap-2 px-3 py-3 sm:gap-3" aria-live="polite">
                  <button
                    type="button"
                    onClick={recorder.cancelRecording}
                    aria-label={t("aiIntake.micCancelBtn")}
                    title={t("aiIntake.micCancelBtn")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface text-fg-secondary transition-colors hover:bg-danger-soft hover:text-danger-text"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-danger-solid" aria-hidden="true" />
                    <div
                      className="flex h-8 min-w-0 flex-1 items-center justify-between gap-[2px] overflow-hidden"
                      aria-hidden="true"
                    >
                      {recorder.levels.map((level, i) => (
                        <span
                          key={i}
                          className="w-1 flex-1 rounded-full bg-brand-500 transition-[height] duration-75"
                          style={{ height: `${Math.round(level * 100)}%` }}
                        />
                      ))}
                    </div>
                    <span className="shrink-0 font-mono text-xs font-medium text-fg-secondary">
                      {formatTimer(recorder.secondsElapsed)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={recorder.stopRecording}
                    aria-label={t("aiIntake.micDoneAria")}
                    title={t("aiIntake.micDoneAria")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700"
                  >
                    <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                  </button>
                </div>
              ) : recorder.status === "transcribing" ? (
                <div className="flex items-center gap-2 px-4 py-4 text-xs font-medium text-info-text" aria-live="polite">
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t("aiIntake.micTranscribing")}</span>
                </div>
              ) : (
                <>
                  <label htmlFor="ai-intake-input" className="sr-only">
                    {t("aiIntake.inputPlaceholder")}
                  </label>
                  <textarea
                    ref={textareaRef}
                    id="ai-intake-input"
                    rows={1}
                    value={input}
                    maxLength={1500}
                    disabled={streaming}
                    onChange={(e) => setInput(e.target.value)}
                    onCompositionStart={() => {
                      composingRef.current = true;
                    }}
                    onCompositionEnd={() => {
                      composingRef.current = false;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        if (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
                          return;
                        }
                        e.preventDefault();
                        sendFreeTextTurn(input);
                      }
                    }}
                    placeholder={t("aiIntake.inputPlaceholder")}
                    className="block w-full resize-none border-0 bg-transparent px-4 pb-2 pt-3 text-sm leading-5 text-fg placeholder:text-fg-muted focus:outline-none focus:ring-0 focus-visible:outline-none disabled:opacity-60"
                  />

                  <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={files.length >= MAX_UPLOAD_FILES}
                        onClick={() => fileInputRef.current?.click()}
                        aria-label={t("aiIntake.attachBtnAria")}
                        title={t("aiIntake.attachBtnAria")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Plus className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={files.length >= MAX_UPLOAD_FILES || streaming}
                        onClick={() => setCameraOpen(true)}
                        aria-label="Take photo with camera"
                        title="Take photo with camera"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={streaming}
                        onClick={() => {
                          tts.stop();
                          void recorder.startRecording(chatLocale);
                        }}
                        aria-label={t("aiIntake.micStartAria")}
                        title={t("aiIntake.micStartAria")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Mic className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <select
                        value={chatLocale}
                        onChange={(e) => {
                          setLocaleOverridden(true);
                          setChatLocale(e.target.value as Locale);
                        }}
                        aria-label={t("aiIntake.composerLangAria")}
                        title={t("aiIntake.composerLangAria")}
                        className="h-8 rounded-full border border-border-subtle bg-surface px-2.5 text-xs font-medium text-fg transition-colors hover:border-border-strong focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      >
                        {COMPOSER_LOCALE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code} lang={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {streaming ? (
                      <button
                        type="button"
                        onClick={handleStop}
                        aria-label={t("aiIntake.stopBtn")}
                        title={t("aiIntake.stopBtn")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-solid text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger-solid"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!input.trim() && pendingComposerFiles.length === 0}
                        aria-label={t("aiIntake.sendBtn")}
                        title={t("aiIntake.sendBtn")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-fg-muted"
                      >
                        <ArrowUp className="h-4 w-4 rotate-90 stroke-[2.5]" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-fg-muted">
              <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              {t("aiIntake.privacyNote")}
            </p>
          </form>
        </section>

        {/* Live Draft Review & Confirm column */}
        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-fg">{t("aiIntake.draftTitle")}</h3>
                <p className="mt-0.5 text-xs text-fg-muted">
                  {draftReady ? t("aiIntake.draftReadySubtitle") : t("aiIntake.draftSubtitle")}
                </p>
              </div>
              {confidence !== null && (
                <span className="rounded-full bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                  {Math.round(confidence * 100)}%
                </span>
              )}
            </div>

            {/* Smart Auto-Location Status Bar */}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-elevated/70 px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                {autoLocState === "detecting" ? (
                  <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-info-text" aria-hidden="true" />
                ) : geoCoords ? (
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                )}
                <span className="truncate text-fg-secondary">
                  {autoLocState === "detecting"
                    ? "Auto-detecting live GPS..."
                    : geoCoords
                      ? `GPS pinned (${geoCoords.lat.toFixed(4)}, ${geoCoords.lng.toFixed(4)})${
                          geoCoords.accuracyMeters ? ` · ±${geoCoords.accuracyMeters}m` : ""
                        }`
                      : autoLocState === "denied"
                        ? "GPS blocked — type location or retry"
                        : "GPS auto-location ready"}
                </span>
              </div>
              <button
                type="button"
                disabled={autoLocState === "detecting"}
                onClick={() =>
                  void triggerSmartAutoLocation({ force: true, respectManualLocation: false })
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-fg disabled:opacity-50"
                title="Detect current GPS location"
              >
                <RefreshCw
                  className={cn("h-3 w-3", autoLocState === "detecting" && "animate-spin")}
                  aria-hidden="true"
                />
                {geoCoords ? "Refresh" : "Detect"}
              </button>
            </div>

            {policy?.needsHumanReview && (
              <div className="mt-3 rounded-xl border border-warning-ring bg-warning-soft p-3 text-xs text-warning-text">
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("aiIntake.humanReviewBadge")}
                </p>
                {uniqueReasons.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px]">
                    {uniqueReasons.map((key) => (
                      <li key={key}>{t(key)}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <dl className="mt-4 divide-y divide-border-subtle text-xs">
              {draftSummaryFields.map(({ key, label, value }) => {
                const isEditing = editingField === key;
                return (
                  <div key={key} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="font-medium text-fg-muted">
                        {label}
                        {manualFields[key] && (
                          <span className="ml-1.5 rounded bg-surface-elevated px-1.5 py-0.5 text-[10px] text-fg-secondary">
                            {t("aiIntake.manualTag")}
                          </span>
                        )}
                      </dt>
                      <button
                        type="button"
                        onClick={() => setEditingField(isEditing ? null : key)}
                        className="text-[11px] font-medium text-info-text hover:underline"
                      >
                        {isEditing ? t("aiIntake.doneBtn") : t("aiIntake.editBtn")}
                      </button>
                    </div>
                    {isEditing ? (
                      renderInlineEditor(key)
                    ) : (
                      <dd className="mt-1 wrap-break-word font-serif text-sm text-fg">
                        {value.trim() ? (
                          value
                        ) : (
                          <span className="font-sans text-xs text-fg-muted">
                            {t("common.notEnteredYet")}
                          </span>
                        )}
                      </dd>
                    )}
                    {key === "location" && (
                      <button
                        type="button"
                        disabled={autoLocState === "detecting"}
                        onClick={() =>
                          void triggerSmartAutoLocation({ force: true, respectManualLocation: false })
                        }
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-[11px] font-medium text-fg-secondary transition-colors hover:border-brand-500 hover:bg-accent-soft hover:text-accent-text disabled:opacity-50"
                      >
                        {autoLocState === "detecting" ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <LocateFixed className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                        )}
                        {autoLocState === "detecting"
                          ? "Detecting current location..."
                          : "Use Current Location"}
                      </button>
                    )}
                  </div>
                );
              })}
            </dl>

            <div className="mt-5 space-y-2.5">
              <Button
                size="lg"
                className="w-full"
                onClick={() => {
                  setAiSubmitError(null);
                  setConfirmOpen(true);
                  if (!geoCoords && autoLocState !== "denied") {
                    void triggerSmartAutoLocation({ force: false, respectManualLocation: true });
                  }
                }}
                disabled={!draft.title.trim() && !draft.description.trim()}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t("aiIntake.confirmDraftBtn")}
              </Button>
              <Button variant="secondary" className="w-full" onClick={onSwitchToManual}>
                <FileEdit className="h-4 w-4" aria-hidden="true" />
                {t("aiIntake.editInManualBtn")}
              </Button>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-fg-muted">
              Auto-location pins live GPS coordinates & street address before saving to PostgreSQL.
            </p>
          </section>
        </aside>
      </div>

      {feedbackToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-accent-ring bg-surface px-4 py-2 text-xs font-semibold text-accent-text shadow-elevated"
        >
          {feedbackToast}
        </div>
      )}

      <LiveCameraCaptureDialog
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => processIncomingFiles([file])}
      />

      <Dialog
        open={confirmOpen}
        onClose={() => {
          if (!aiSubmitting) setConfirmOpen(false);
        }}
        title={t("aiIntake.confirmDialogTitle")}
        description="Review your AI-prepared complaint and live GPS location before saving to PostgreSQL."
      >
        <div className="space-y-4 text-sm text-fg-secondary">
          <div className="space-y-1.5 rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
            <p className="font-serif font-semibold text-fg">
              {draft.title.trim() || t("common.notEnteredYet")}
            </p>
            <p className="text-fg-muted">
              {draft.category ? tCategory(draft.category) : t("common.unselected")} · {draft.ward} ·{" "}
              {tPriority(draft.priority)}
            </p>
            <p className="flex items-center gap-1.5 text-fg-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-info-text" aria-hidden="true" />
              <span>
                {draft.location.trim() || "Auto-detecting GPS location on submit..."}
                {geoCoords
                  ? ` (${geoCoords.lat.toFixed(4)}, ${geoCoords.lng.toFixed(4)})`
                  : ""}
              </span>
            </p>
            {policy?.needsHumanReview && (
              <p className="pt-1 font-semibold text-warning-text">
                {t("aiIntake.humanReviewBadge")}
              </p>
            )}
          </div>

          {aiSubmitError && (
            <p
              role="alert"
              className="rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
            >
              {aiSubmitError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              disabled={aiSubmitting}
              onClick={() => {
                setConfirmOpen(false);
                onSwitchToManual();
              }}
            >
              {t("aiIntake.editInManualBtn")}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={aiSubmitting || files.some((f) => f.analyzing)}
              onClick={() => void handleDirectAiSubmit()}
            >
              {aiSubmitting || files.some((f) => f.analyzing) ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              {aiSubmitting
                ? "Submitting..."
                : files.some((f) => f.analyzing)
                  ? "Analyzing Photo..."
                  : "Submit Complaint"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Success Dialog after direct AI submission to PostgreSQL */}
      <Dialog
        open={aiSubmittedRecord !== null}
        onClose={() => setAiSubmittedRecord(null)}
        title="Complaint Registered Successfully"
        description="Your AI-assisted complaint and GPS location have been saved in PostgreSQL."
      >
        {aiSubmittedRecord && (
          <div className="space-y-4 text-sm text-fg-secondary">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-accent-ring bg-accent-soft px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-fg-muted">
                  Unique Ticket ID
                </p>
                <p className="mt-0.5 font-mono text-base font-bold text-accent-text">
                  {getTicketCode(aiSubmittedRecord)}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-fg-muted">
                  Ref: {aiSubmittedRecord.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(getTicketCode(aiSubmittedRecord))
                    .then(() => {
                      setCopiedAiTicket(true);
                      setTimeout(() => setCopiedAiTicket(false), 2000);
                    });
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-elevated"
              >
                {copiedAiTicket ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy ID
                  </>
                )}
              </button>
            </div>

            <div className="space-y-1.5 rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
              <p className="font-semibold text-fg">{aiSubmittedRecord.title}</p>
              <p className="text-fg-muted">
                {tCategory(aiSubmittedRecord.category)} · {aiSubmittedRecord.ward} ·{" "}
                {tPriority(aiSubmittedRecord.priority)}
              </p>
              <p className="text-fg-secondary">
                Location: <span className="font-medium text-fg">{aiSubmittedRecord.location}</span>
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setAiSubmittedRecord(null);
                  onStartOver();
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Complaint
              </Button>
              <Button
                href={`/track?id=${encodeURIComponent(getTicketCode(aiSubmittedRecord))}`}
                variant="primary"
              >
                {t("submit.dialogTrack")}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
