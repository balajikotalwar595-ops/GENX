"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Edit3,
  FileEdit,
  FileText,
  LoaderCircle,
  Lock,
  MapPin,
  Mic,
  PhoneCall,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import type { GeoCoordinates } from "@/components/ui/CurrentLocationInput";
import type { SelectedEvidenceFile } from "./SubmitComplaintForm";
import AiMessageActions from "./AiMessageActions";
import { useIntakeTts } from "./useIntakeTts";
import { useVoiceRecorder, type VoiceErrorCode } from "./useVoiceRecorder";
import {
  EMERGENCY_COPY,
  EMERGENCY_NUMBER,
  MAX_AI_QUESTIONS,
  detectEmergencyKindsFromText,
} from "@/backend/config/temporaryIntakePolicy";
import { COMPLAINT_CATEGORIES, WARD_OPTIONS } from "@/data/dashboard";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { cn, formatFileSize } from "@/lib/format";
import type { ComplaintCategory, ComplaintPriority } from "@/types/dashboard";
import type {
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
  onFilesChange: (files: SelectedEvidenceFile[]) => void;
  onRestoreSnapshot: (snapshot: IntakeTurnSnapshot) => void;
  onAcceptSuggestion: (field: IntakeFieldKey) => void;
  onDismissSuggestion: (field: IntakeFieldKey) => void;
  onSwitchToManual: () => void;
  onStartOver: () => void;
  archivedCount: number;
}

function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeDraftForRequest(draft: IntakeDraft): PartialIntakeDraft {
  // Strictly sends ONLY non-PII complaint fields (never name, email, phone, or GPS coords).
  const out: PartialIntakeDraft = {};
  if (draft.title.trim()) out.title = draft.title.trim();
  if (draft.category) out.category = draft.category;
  if (draft.priority) out.priority = draft.priority;
  if (draft.description.trim()) out.description = draft.description.trim();
  if (draft.ward.trim()) out.ward = draft.ward.trim();
  if (draft.location.trim()) out.location = draft.location.trim();
  if (draft.landmark.trim()) out.landmark = draft.landmark.trim();
  if (draft.duration.trim()) out.duration = draft.duration.trim();
  if (draft.impact.trim()) out.impact = draft.impact.trim();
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

const STT_ERROR_KEY: Record<VoiceErrorCode, string> = {
  unsupported: "aiIntake.sttErrUnsupported",
  insecure_context: "aiIntake.sttErrInsecureContext",
  permission_denied: "aiIntake.sttErrPermissionDenied",
  no_mic: "aiIntake.sttErrNoMic",
  too_large: "aiIntake.sttErrTooLarge",
  empty_transcript: "aiIntake.sttErrEmpty",
  rate_limited: "aiIntake.sttErrRateLimited",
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
}: AiIntakeAssistantProps) {
  const { locale: siteLocale, t, tCategory, tPriority } = useI18n();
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
  const [startOverConfirmOpen, setStartOverConfirmOpen] = useState<boolean>(false);
  const [transcriptNotice, setTranscriptNotice] = useState<boolean>(false);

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
    };
  }, []);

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
  const hasUserMessages = messages.some((m) => m.role === "user");
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id ?? null;

  const updateAssistantMessage = (id: string, patch: Partial<IntakeChatMessage>) => {
    const next = messagesRef.current.map((m) => (m.id === id ? { ...m, ...patch } : m));
    messagesRef.current = next;
    onMessagesChange(next);
  };

  const handleRequestLocationTool = (assistantMsgId: string, snapshotDraft: IntakeDraft, snapshotManual: ManualFieldsMap) => {
    if (geoCoords || snapshotDraft.location.trim()) return;

    const isLocalOrSecure =
      typeof window !== "undefined" &&
      (window.isSecureContext ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1" ||
        window.location.hostname === "[::1]");

    if (!isLocalOrSecure || typeof navigator === "undefined" || !("geolocation" in navigator)) {
      updateAssistantMessage(assistantMsgId, { locationToolState: "unavailable" });
      return;
    }

    updateAssistantMessage(assistantMsgId, { locationToolState: "requesting" });

    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Store exact coordinates strictly in client-side state (NEVER sent to LLM).
        onGeoCoordsChange({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : undefined,
        });
        // Fill location label cleanly only if not manually typed yet.
        if (!snapshotManual.location && !snapshotDraft.location.trim()) {
          onManualFieldChange("location", DETECTED_LOCATION_PLACEHOLDER[chatLocale]);
        }
        updateAssistantMessage(assistantMsgId, { locationToolState: "granted" });
      },
      () => {
        updateAssistantMessage(assistantMsgId, { locationToolState: "denied" });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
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
  }) => {
    const { conversation, snapshotBefore, triggerTextForSafety, clearInput } = params;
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
      const response = await fetch("/api/intake/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          locale: chatLocale,
          messages: conversation.map((m) => ({ role: m.role, content: m.content })),
          currentDraft: sanitizeDraftForRequest(snapshotBefore.draft),
          manualFields: (Object.keys(snapshotBefore.manualFields) as IntakeFieldKey[]).filter(
            (k) => snapshotBefore.manualFields[k],
          ),
          questionCount: Math.min(snapshotBefore.questionCount, MAX_AI_QUESTIONS),
          locationAlreadyShared: Boolean(geoCoords || snapshotBefore.draft.location.trim()),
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
            const combined = [event.assistantMessage, event.nextQuestion].filter(Boolean).join("\n\n");
            if (combined) setStreamingText(combined);
            if (event.activeStep) onActiveStepChange(event.activeStep);
          } else if (event.type === "done") {
            const data = event.data;
            const textParts = [data.assistantMessage, data.nextQuestion].filter(Boolean);
            const assistantMsg: IntakeChatMessage = {
              id: makeMessageId(),
              role: "assistant",
              content: textParts.join("\n\n"),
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

            void tts.play(assistantMsg.id, assistantMsg.content, chatLocale, { manual: false });
          } else if (event.type === "error") {
            onPolicyChange(event.policy);
            setErrorMsg(t("aiIntake.errUnavailable"));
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

  const sendFreeTextTurn = (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || inFlightRef.current || streaming) return;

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
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    void executeChatTurn({
      conversation: [...lockedPrev, userMsg],
      snapshotBefore: snapshot,
      triggerTextForSafety: trimmed,
      clearInput: true,
    });
  };

  const handleOptionSelect = (assistantMsgId: string, optionText: string) => {
    if (inFlightRef.current || streaming) return;

    const snapshot = captureSnapshot();
    // Mark choice inside the assistant bubble and lock that list — NO separate user bubble added!
    const lockedConversation = messages.map((m) =>
      m.id === assistantMsgId
        ? { ...m, selectedOption: optionText, optionsLocked: true }
        : m.role === "assistant" && m.quickReplies?.length && !m.optionsLocked
          ? { ...m, optionsLocked: true }
          : m,
    );
    const hiddenTurn: IntakeChatMessage = {
      id: makeMessageId(),
      role: "user",
      content: optionText,
      hiddenFromUi: true,
      createdAt: new Date().toISOString(),
    };
    void executeChatTurn({
      conversation: [...lockedConversation, hiddenTurn],
      snapshotBefore: snapshot,
      triggerTextForSafety: optionText,
      clearInput: false,
    });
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

  const handleBack = (): void => {
    if (streaming || messages.length === 0) return;
    setErrorMsg(null);
    let idx = messages.length - 1;
    while (idx >= 0 && messages[idx].role === "assistant") idx -= 1;
    if (idx < 0) return;
    const targetUser = messages[idx];
    const kept = messages.slice(0, idx).map((m) =>
      m.role === "assistant" && m.id === messages[idx - 1]?.id
        ? { ...m, optionsLocked: false, selectedOption: undefined }
        : m,
    );
    const assistantAfter = messages[idx + 1];
    if (assistantAfter?.snapshotBefore) {
      onRestoreSnapshot(assistantAfter.snapshotBefore);
    } else {
      onDraftReadyChange(false);
      const qCount = kept.filter((m) => m.role === "assistant").length;
      onQuestionCountChange(Math.min(MAX_AI_QUESTIONS, qCount));
    }
    messagesRef.current = kept;
    onMessagesChange(kept);
    if (!targetUser.hiddenFromUi) setInput(targetUser.content);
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

  const handleAttachChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setFileError(null);
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (picked.length === 0) return;

    const remainingSlots = MAX_UPLOAD_FILES - files.length;
    if (remainingSlots <= 0) {
      setFileError(t("aiIntake.fileErrMaxCount"));
      return;
    }

    const accepted: SelectedEvidenceFile[] = [];
    for (const file of picked.slice(0, remainingSlots)) {
      if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
        setFileError(t("aiIntake.fileErrType"));
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setFileError(t("aiIntake.fileErrSize"));
        continue;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type: file.type,
        size: file.size,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      });
    }
    if (picked.length > remainingSlots) {
      setFileError(t("aiIntake.fileErrMaxCount"));
    }
    if (accepted.length > 0) {
      onFilesChange([...files, ...accepted].slice(0, MAX_UPLOAD_FILES));
    }
  };

  const removeAttachedFile = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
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

  const draftSummaryFields: Array<{ key: IntakeFieldKey; label: string; value: string }> = [
    { key: "title", label: t("submit.titleLabel"), value: draft.title },
    {
      key: "category",
      label: t("submit.categoryLabel"),
      value: draft.category ? tCategory(draft.category) : "",
    },
    { key: "priority", label: t("complaints.colPriority"), value: tPriority(draft.priority) },
    { key: "ward", label: t("complaints.ward"), value: draft.ward },
    { key: "location", label: t("track.locationLabel"), value: draft.location },
    { key: "landmark", label: t("submit.landmarkLabel"), value: draft.landmark },
    { key: "description", label: t("submit.descLabel"), value: draft.description },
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
        <section className="flex flex-col rounded-2xl border border-border-subtle bg-surface shadow-card xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text ring-1 ring-accent-ring">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-fg sm:text-base">
                  {t("aiIntake.chatTitle")}
                </h2>
                <p className="truncate text-[11px] text-fg-muted">
                  {t("aiIntake.questionCounter", {
                    current: Math.min(questionCount, MAX_AI_QUESTIONS),
                    max: MAX_AI_QUESTIONS,
                  })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={tts.toggleMute}
                aria-label={tts.muted ? t("aiIntake.ttsUnmuteAria") : t("aiIntake.ttsMuteAria")}
                aria-pressed={tts.muted}
                title={tts.muted ? t("aiIntake.ttsUnmuteAria") : t("aiIntake.ttsMuteAria")}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                  tts.muted
                    ? "border-border-subtle bg-surface-elevated text-fg-muted hover:text-fg"
                    : "border-accent-ring bg-accent-soft text-accent-text hover:opacity-90",
                )}
              >
                {tts.muted ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {tts.muted ? t("aiIntake.ttsMutedLabel") : t("aiIntake.ttsUnmutedLabel")}
                </span>
              </button>
              {archivedCount > 0 && (
                <span className="inline-flex min-h-9 items-center rounded-full bg-surface-elevated px-2.5 text-[11px] font-medium text-fg-secondary">
                  {t("aiIntake.archivedCountBadge", { count: archivedCount })}
                </span>
              )}
              {hasUserMessages && (
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={streaming}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-2.5 text-xs font-medium text-fg-secondary hover:bg-surface-elevated hover:text-fg disabled:opacity-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("aiIntake.backBtn")}
                </button>
              )}
              {(hasUserMessages || draftReady) && (
                <button
                  type="button"
                  onClick={() => setStartOverConfirmOpen(true)}
                  disabled={streaming}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-2.5 text-xs font-medium text-fg-secondary hover:bg-surface-elevated hover:text-fg disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("aiIntake.startOverBtn")}
                </button>
              )}
            </div>
          </div>

          {/* Conversation thread */}
          <div className="min-h-65 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {messages.length === 0 && !streaming && (
              <div className="space-y-4">
                <div>
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-border-subtle bg-surface-elevated px-4 py-3 text-sm leading-relaxed text-fg sm:max-w-[82%]">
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
                        { manual: true },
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
                        onClick={() => sendFreeTextTurn(chip)}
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
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[92%] rounded-2xl rounded-tr-sm bg-brand-600 px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[82%]">
                      <p className="whitespace-pre-line">{msg.content}</p>
                      <div className="mt-1.5 flex justify-end">
                        <button
                          type="button"
                          disabled={streaming}
                          onClick={() => handleEditMessage(idx)}
                          className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-white/25 disabled:opacity-50"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          {t("aiIntake.editBtn")}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              const hasOptions = Boolean(msg.quickReplies && msg.quickReplies.length > 0);
              const isLocked = Boolean(msg.optionsLocked || msg.selectedOption || streaming);
              const isLatestAssistant = msg.id === lastAssistantId;

              return (
                <div key={msg.id} className="flex flex-col items-start">
                  <div className="w-full max-w-[94%] rounded-2xl rounded-tl-sm border border-border-subtle bg-surface-elevated px-4 py-3 text-sm leading-relaxed text-fg sm:max-w-[84%]">
                    <p className="whitespace-pre-line">{msg.content}</p>

                    {renderLocationStatus(msg.locationToolState)}

                    {hasOptions && (
                      <div
                        role="radiogroup"
                        aria-label={t("aiIntake.quickRepliesAria")}
                        className="mt-3 space-y-1.5 border-t border-border-subtle pt-3"
                      >
                        {msg.quickReplies!.slice(0, 4).map((option) => {
                          const selected = msg.selectedOption === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              disabled={isLocked}
                              onClick={() => handleOptionSelect(msg.id, option)}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm",
                                selected
                                  ? "border-brand-600 bg-accent-soft text-accent-text"
                                  : isLocked
                                    ? "cursor-default border-border-subtle bg-surface/60 text-fg-muted opacity-75"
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
                    )}
                  </div>

                  <AiMessageActions
                    text={msg.content}
                    isPlaying={tts.playingId === msg.id}
                    isLoadingAudio={tts.loadingId === msg.id}
                    usedFallback={tts.usedFallback}
                    feedback={msg.feedback ?? null}
                    canRegenerate={isLatestAssistant && Boolean(msg.snapshotBefore)}
                    disabled={streaming}
                    onPlayToggle={() =>
                      void tts.play(msg.id, msg.content, chatLocale, { manual: true })
                    }
                    onFeedback={(next) => updateAssistantMessage(msg.id, { feedback: next })}
                    onRegenerate={() => handleRegenerate(msg.id)}
                  />
                </div>
              );
            })}

            {streaming && (
              <div className="flex justify-start" aria-live="polite">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-border-subtle bg-surface-elevated px-4 py-3 text-sm leading-relaxed text-fg sm:max-w-[82%]">
                  {streamingText ? (
                    <div className="space-y-1.5">
                      <p className="whitespace-pre-line">{streamingText}</p>
                      <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted">
                        <LoaderCircle className="h-3 w-3 animate-spin text-accent-text" aria-hidden="true" />
                        {t("aiIntake.thinking")}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-xs text-fg-muted">
                      <LoaderCircle className="h-4 w-4 animate-spin text-accent-text" aria-hidden="true" />
                      <span>{t("aiIntake.thinking")}</span>
                      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-text [animation-delay:-0.3s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-text [animation-delay:-0.15s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-text" />
                      </span>
                    </span>
                  )}
                </div>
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
                      : key === "priority"
                        ? tPriority(raw as ComplaintPriority)
                        : raw;
                  return (
                    <li
                      key={key}
                      className="flex flex-col gap-2 rounded-xl border border-info-ring bg-surface p-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0 text-fg-secondary">
                        <strong className="text-fg">{key}:</strong> {display}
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
              {/* Attached photo/file previews inside the composer box (never sent to LLM) */}
              {files.length > 0 && (
                <div className="flex flex-wrap gap-2 border-b border-border-subtle/70 px-3 pb-2 pt-2.5">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className="group relative flex items-center gap-2 rounded-xl border border-border-subtle bg-surface p-1.5 pr-7"
                    >
                      {file.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={file.previewUrl}
                          alt={file.name}
                          className="h-10 w-10 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-info-soft text-info-text">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                      <div className="max-w-28 min-w-0">
                        <p className="truncate text-[11px] font-medium text-fg">{file.name}</p>
                        <p className="text-[10px] text-fg-muted">{formatFileSize(file.size)}</p>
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
                        disabled={!input.trim()}
                        aria-label={t("aiIntake.sendBtn")}
                        title={t("aiIntake.sendBtn")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-fg-muted"
                      >
                        <ArrowUp className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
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
                      <dd className="mt-1 wrap-break-word text-sm text-fg">
                        {value.trim() ? (
                          value
                        ) : (
                          <span className="text-xs text-fg-muted">{t("common.notEnteredYet")}</span>
                        )}
                      </dd>
                    )}
                  </div>
                );
              })}
            </dl>

            <div className="mt-5 space-y-2.5">
              <Button
                size="lg"
                className="w-full"
                onClick={() => setConfirmOpen(true)}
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
              {t("aiIntake.noDbNotice")}
            </p>
          </section>
        </aside>
      </div>

      <Dialog
        open={startOverConfirmOpen}
        onClose={() => setStartOverConfirmOpen(false)}
        title={t("aiIntake.startOverDialogTitle")}
        description={t("aiIntake.startOverDialogDesc")}
      >
        <div className="space-y-4 text-sm text-fg-secondary">
          <p className="leading-relaxed">{t("aiIntake.startOverDialogBody")}</p>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setStartOverConfirmOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setStartOverConfirmOpen(false);
                setErrorMsg(null);
                setFileError(null);
                setStoppedNotice(false);
                setTranscriptNotice(false);
                recorder.cancelRecording();
                recorder.clearError();
                tts.stop();
                setInput("");
                onStartOver();
              }}
            >
              {t("aiIntake.startOverConfirmBtn")}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t("aiIntake.confirmDialogTitle")}
        description={t("aiIntake.confirmDialogDesc")}
      >
        <div className="space-y-4 text-sm text-fg-secondary">
          <p className="leading-relaxed">{t("aiIntake.confirmDialogBody")}</p>
          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
            <p className="font-semibold text-fg">
              {draft.title.trim() || t("common.notEnteredYet")}
            </p>
            <p className="mt-1 text-fg-muted">
              {draft.category ? tCategory(draft.category) : t("common.unselected")} · {draft.ward} ·{" "}
              {tPriority(draft.priority)}
            </p>
            {policy?.needsHumanReview && (
              <p className="mt-2 font-semibold text-warning-text">
                {t("aiIntake.humanReviewBadge")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              {t("aiIntake.continueEditing")}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmOpen(false);
                onSwitchToManual();
              }}
            >
              {t("aiIntake.editInManualBtn")}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
