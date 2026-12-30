"use client";

import {
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileImage,
  FileText,
  LoaderCircle,
  MapPin,
  Paperclip,
  PhoneCall,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, SelectInput, TextArea, TextInput } from "@/components/ui/FormField";
import CurrentLocationInput, {
  type GeoCoordinates,
  type ResolvedLocationPayload,
} from "@/components/ui/CurrentLocationInput";
import type { PolicyOptionsPayload } from "@/backend/services/policyOptionsService";
import LocationPreviewMap from "./LocationPreviewMap";
import LiveCameraCaptureDialog from "./LiveCameraCaptureDialog";
import { EMERGENCY_NUMBER } from "@/backend/config/temporaryIntakePolicy";
import { COMPLAINT_CATEGORIES, WARD_OPTIONS } from "@/data/dashboard";
import { createComplaintViaApi, getTicketCode } from "@/lib/complaintStore";
import {
  detectCurrentLocationAdvanced,
  queryGeolocationPermission,
  WARD_COORDINATES,
} from "@/lib/locationAuto";
import { analyzeEvidenceFileOnClient } from "@/lib/evidenceMetadata";
import { formatFileSize } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import {
  localizePolicyCategoryGroup,
  localizePolicySubcategory,
  localizeTaluka,
} from "@/i18n/policyLabels";
import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  EvidenceMetadata,
  EvidencePreview,
} from "@/types/dashboard";
import type {
  IntakeDraft,
  IntakeFieldKey,
  PendingSuggestionsMap,
  PolicyAssessment,
} from "@/types/intake";

const WARD_COORDS: Record<string, { lat: number; lng: number }> = {
  "Ward 3 – Civil Lines": { lat: 19.086, lng: 72.874 },
  "Ward 5 – Shivaji Nagar": { lat: 19.0795, lng: 72.868 },
  "Ward 7 – Lakeview": { lat: 19.0825, lng: 72.885 },
  "Ward 9 – Station Road": { lat: 19.065, lng: 72.881 },
  "Ward 12 – Sector 12": { lat: 19.076, lng: 72.8777 },
  "Ward 14 – MG Road": { lat: 19.069, lng: 72.871 },
};

const MAX_FILES = 4;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export interface SelectedEvidenceFile {
  id: string;
  name: string;
  type: string;
  size: number;
  previewUrl?: string;
  previewDataUrl?: string;
  metadata?: EvidenceMetadata;
  analyzing?: boolean;
}

export type FilesUpdater =
  | SelectedEvidenceFile[]
  | ((prev: SelectedEvidenceFile[]) => SelectedEvidenceFile[]);

interface FormErrors {
  title?: string;
  category?: string;
  description?: string;
  ward?: string;
  location?: string;
}

interface SubmitComplaintFormProps {
  draft: IntakeDraft;
  pendingSuggestions: PendingSuggestionsMap;
  policy: PolicyAssessment | null;
  policyOptions: PolicyOptionsPayload;
  geoCoords: GeoCoordinates | null;
  files: SelectedEvidenceFile[];
  onFieldChange: <K extends IntakeFieldKey>(field: K, value: IntakeDraft[K]) => void;
  onGeoCoordsChange: (coords: GeoCoordinates | null) => void;
  onFilesChange: (updater: FilesUpdater) => void;
  onAcceptSuggestion: (field: IntakeFieldKey) => void;
  onDismissSuggestion: (field: IntakeFieldKey) => void;
  onReset: () => void;
}

function SuggestionChip({
  value,
  onAccept,
  onDismiss,
}: {
  value: string;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-xl border border-info-ring bg-info-soft p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0 text-fg-secondary">
        <span className="inline-flex items-center gap-1 font-semibold text-info-text">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t("aiIntake.suggestionPrefix")}
        </span>{" "}
        <span className="font-medium text-fg">{value}</span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 font-medium text-fg-secondary hover:bg-surface-elevated hover:text-fg"
        >
          {t("aiIntake.keepMine")}
        </button>
        <button
          type="button"
          onClick={onAccept}
          className="rounded-lg bg-info-solid px-2.5 py-1.5 font-semibold text-white hover:opacity-90"
        >
          {t("aiIntake.useSuggestion")}
        </button>
      </div>
    </div>
  );
}

export default function SubmitComplaintForm({
  draft,
  pendingSuggestions,
  policy,
  policyOptions,
  geoCoords,
  files,
  onFieldChange,
  onGeoCoordsChange,
  onFilesChange,
  onAcceptSuggestion,
  onDismissSuggestion,
  onReset,
}: SubmitComplaintFormProps) {
  const { locale, t, tCategory, tPriority } = useI18n();
  const { user } = useAuth();
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<boolean>(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<ComplaintDetail | null>(null);
  const [copiedId, setCopiedId] = useState<boolean>(false);
  const [lightboxFile, setLightboxFile] = useState<SelectedEvidenceFile | null>(null);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);

  const isAnalyzingAny = files.some((f) => f.analyzing);
  const hasAiGeneratedEvidence = files.some(
    (f) => f.metadata?.aiAnalysis?.verdict === "AI_GENERATED",
  );

  const selectedCoords = geoCoords ?? WARD_COORDINATES[draft.ward] ?? { lat: 19.076, lng: 72.8777 };

  const handleResolvedLocation = (details: ResolvedLocationPayload): void => {
    // On auto-trigger, never overwrite text the citizen already typed.
    // On explicit manual click ("Use Current Location" / "Refresh GPS"), always fill fresh address.
    if (!details.isAuto || !draft.location.trim()) {
      onFieldChange("location", details.address);
      clearFieldError("location");
    }
    if (details.landmark && (!details.isAuto || !draft.landmark.trim())) {
      onFieldChange("landmark", details.landmark);
    }
    if (details.nearestWard && (!details.isAuto || !draft.ward)) {
      onFieldChange("ward", details.nearestWard);
      clearFieldError("ward");
    }
  };

  const addSelectedFiles = (incoming: File[]): void => {
    setFileError(null);
    if (incoming.length === 0) return;

    const remainingSlots = MAX_FILES - files.length;
    if (remainingSlots <= 0) {
      setFileError(`Maximum ${MAX_FILES} files allowed.`);
      return;
    }

    const rejectedReasons: string[] = [];
    const acceptedPairs: Array<{ item: SelectedEvidenceFile; raw: File }> = [];

    for (const file of incoming) {
      if (acceptedPairs.length >= remainingSlots) {
        rejectedReasons.push(`Only ${MAX_FILES} files can be attached.`);
        break;
      }
      if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
        rejectedReasons.push(`${file.name}: unsupported format (use JPG, PNG, WebP, or PDF).`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejectedReasons.push(`${file.name}: exceeds 5 MB limit.`);
        continue;
      }
      const isImage = file.type.startsWith("image/");
      const id = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      acceptedPairs.push({
        raw: file,
        item: {
          id,
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          previewUrl: isImage ? URL.createObjectURL(file) : undefined,
          analyzing: isImage,
        },
      });
    }

    if (acceptedPairs.length > 0) {
      const nextItems = acceptedPairs.map((pair) => pair.item);
      onFilesChange((prev) => [...prev, ...nextItems].slice(0, MAX_FILES));

      for (const { item, raw } of acceptedPairs) {
        void analyzeEvidenceFileOnClient(raw).then(({ previewDataUrl, metadata }) => {
          onFilesChange((prev) =>
            prev.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    previewDataUrl,
                    metadata,
                    analyzing: false,
                  }
                : entry,
            ),
          );
        });
      }
    }
    if (rejectedReasons.length > 0) {
      setFileError(rejectedReasons[0]);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    addSelectedFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const handleDragOver = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(false);
    addSelectedFiles(Array.from(event.dataTransfer.files ?? []));
  };

  const removeFile = (id: string): void => {
    setFileError(null);
    // ComplaintIntakeShell owns object-URL revocation when files change.
    onFilesChange(files.filter((item) => item.id !== id));
  };

  const clearFieldError = (field: keyof FormErrors): void => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (draft.title.trim().length < 5) next.title = t("submit.errTitle");
    if (!draft.category) next.category = t("submit.errCategory");
    if (draft.description.trim().length < 20) next.description = t("submit.errDesc");
    if (!draft.ward) next.ward = t("submit.errWard");
    if (draft.location.trim().length < 4) next.location = t("submit.errLocation");
    return next;
  };

  const focusFirstError = (validationErrors: FormErrors): void => {
    const order: Array<{ key: keyof FormErrors; elementId: string }> = [
      { key: "title", elementId: "complaint-title" },
      { key: "category", elementId: "complaint-category" },
      { key: "description", elementId: "complaint-description" },
      { key: "ward", elementId: "complaint-ward" },
      { key: "location", elementId: "complaint-location" },
    ];
    const first = order.find((item) => validationErrors[item.key]);
    if (!first) return;
    const el = document.getElementById(first.elementId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitError(null);
    if (!user?.uid || !user?.email) {
      setSubmitError("Login required. Please sign in to submit a complaint.");
      return;
    }
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      focusFirstError(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      // Pre-submit auto-location safety net: if GPS permission is already granted and coords aren't captured yet, grab them seamlessly.
      let finalCoords = selectedCoords;
      let finalLocation = draft.location;
      let finalLandmark = draft.landmark;
      let finalWard = draft.ward;

      if (!geoCoords) {
        const perm = await queryGeolocationPermission();
        if (perm === "granted") {
          const live = await detectCurrentLocationAdvanced();
          if (live.ok) {
            finalCoords = live.coordinates;
            onGeoCoordsChange(live.coordinates);
            if (!finalLocation.trim()) {
              finalLocation = live.address;
              onFieldChange("location", live.address);
            }
            if (!finalLandmark.trim() && live.landmark) {
              finalLandmark = live.landmark;
              onFieldChange("landmark", live.landmark);
            }
            if (live.nearestWard) {
              finalWard = live.nearestWard;
              onFieldChange("ward", live.nearestWard);
            }
          }
        }
      }

      const submittedAtIso = new Date().toISOString();
      const evidence: EvidencePreview[] = files.map((file) => {
        const verdict = file.metadata?.aiAnalysis?.verdict;
        const note =
          verdict === "AI_GENERATED"
            ? `AI-generated image flagged (${file.metadata?.aiAnalysis?.confidence ?? 90}% confidence).`
            : verdict === "LIKELY_REAL"
              ? "Attached by citizen · image authenticity checked."
              : "Attached by citizen during complaint submission.";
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
              lat: finalCoords.lat,
              lng: finalCoords.lng,
            },
          },
        };
      });

      const created = await createComplaintViaApi({
        title: draft.title,
        category: draft.category as ComplaintCategory,
        categoryId: draft.categoryId || undefined,
        priority: draft.priority,
        description: draft.description,
        ward: finalWard,
        taluka: draft.taluka || undefined,
        location: finalLocation,
        landmark: finalLandmark,
        coordinates: { lat: finalCoords.lat, lng: finalCoords.lng },
        evidence,
        submittedByUid: user?.uid ?? undefined,
        submittedByName: user?.displayName ?? undefined,
        submittedByEmail: user?.email ?? undefined,
      });

      setCopiedId(false);
      setSubmittedRecord(created);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to save complaint in PostgreSQL.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = (): void => {
    setFileError(null);
    onReset();
    setErrors({});
    setCopiedId(false);
    setSubmittedRecord(null);
  };

  const handleCopyTicketId = async (): Promise<void> => {
    if (!submittedRecord) return;
    try {
      await navigator.clipboard.writeText(getTicketCode(submittedRecord));
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const groupedPolicyCategories = policyOptions.categories.reduce<
    Record<string, PolicyOptionsPayload["categories"]>
  >((acc, item) => {
    const group = item.category;
    if (!acc[group]) acc[group] = [];
    acc[group].push(item);
    return acc;
  }, {});

  const getCategoryDisplayName = (categoryId: string): string => {
    const matched = policyOptions.categories.find((c) => c.categoryId === categoryId);
    return matched
      ? localizePolicySubcategory(matched.categoryId, matched.subcategory, locale)
      : t("submit.policyCategoryPlaceholder");
  };

  const renderSuggestion = (field: IntakeFieldKey) => {
    const val = pendingSuggestions[field];
    if (!val) return null;
    const display =
      field === "category"
        ? tCategory(val as ComplaintCategory)
        : field === "categoryId"
          ? getCategoryDisplayName(val)
          : field === "taluka"
            ? localizeTaluka(val, locale)
            : field === "priority"
              ? tPriority(val as ComplaintPriority)
              : val;
    return (
      <SuggestionChip
        value={display}
        onAccept={() => onAcceptSuggestion(field)}
        onDismiss={() => onDismissSuggestion(field)}
      />
    );
  };

  return (
    <>
      <div className="space-y-4">
        {policy?.emergency && policy.emergencyMessage && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-danger-ring bg-danger-soft p-4 text-danger-text sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-bold">{t("aiIntake.emergencyHeading")}</p>
                <p className="mt-0.5 text-xs leading-relaxed">{policy.emergencyMessage}</p>
              </div>
            </div>
            <a
              href={`tel:${EMERGENCY_NUMBER}`}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-danger-solid px-4 text-xs font-semibold text-white hover:opacity-90"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {t("aiIntake.callEmergency")}
            </a>
          </div>
        )}

        {policy?.needsHumanReview && !policy.emergency && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-warning-ring bg-warning-soft px-4 py-3 text-xs text-warning-text">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="font-semibold">{t("aiIntake.humanReviewBadge")}:</span>{" "}
              {t("aiIntake.humanReviewHint")}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
              <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft font-mono text-xs font-bold text-accent-text ring-1 ring-accent-ring">
                  01
                </span>
                <div>
                  <h3 className="text-base font-semibold text-fg">{t("submit.section1Title")}</h3>
                  <p className="text-xs text-fg-muted">{t("submit.section1Desc")}</p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <FormField
                    id="complaint-title"
                    label={t("submit.titleLabel")}
                    required
                    hint={t("submit.titleHint")}
                    error={errors.title}
                  >
                    <TextInput
                      id="complaint-title"
                      value={draft.title}
                      onChange={(e) => {
                        onFieldChange("title", e.target.value);
                        if (e.target.value.trim().length >= 5) clearFieldError("title");
                      }}
                      maxLength={160}
                      placeholder={t("submit.titlePlaceholder")}
                      required
                    />
                  </FormField>
                  {renderSuggestion("title")}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FormField
                      id="complaint-category"
                      label={t("submit.categoryLabel")}
                      required
                      error={errors.category}
                    >
                      <SelectInput
                        id="complaint-category"
                        value={draft.category}
                        onChange={(e) => {
                          const val = e.target.value as ComplaintCategory | "";
                          onFieldChange("category", val);
                          if (val) clearFieldError("category");
                        }}
                        required
                      >
                        <option value="">{t("submit.categoryPlaceholder")}</option>
                        {COMPLAINT_CATEGORIES.map((item) => (
                          <option key={item} value={item}>
                            {tCategory(item)}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    {renderSuggestion("category")}
                  </div>

                  <div>
                    <FormField
                      id="complaint-policy-category"
                      label={`${t("submit.policyCategoryLabel")} ${t("common.optional")}`}
                      hint={t("submit.policyCategoryHint")}
                    >
                      <SelectInput
                        id="complaint-policy-category"
                        value={draft.categoryId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          onFieldChange("categoryId", nextId);
                          const matched = policyOptions.categories.find(
                            (c) => c.categoryId === nextId,
                          );
                          if (matched?.uiCategory) {
                            onFieldChange("category", matched.uiCategory);
                            clearFieldError("category");
                          }
                        }}
                      >
                        <option value="">{t("submit.policyCategoryPlaceholder")}</option>
                        {Object.entries(groupedPolicyCategories).map(([group, items]) => (
                          <optgroup
                            key={group}
                            label={localizePolicyCategoryGroup(group, locale)}
                          >
                            {items.map((item) => (
                              <option key={item.categoryId} value={item.categoryId}>
                                {localizePolicySubcategory(
                                  item.categoryId,
                                  item.subcategory,
                                  locale,
                                )}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </SelectInput>
                    </FormField>
                    {renderSuggestion("categoryId")}
                  </div>
                </div>

                <div>
                  <FormField
                    id="complaint-priority"
                    label={t("submit.urgencyLabel")}
                    hint={t("submit.urgencyHint")}
                  >
                    <SelectInput
                      id="complaint-priority"
                      value={draft.priority}
                      onChange={(e) =>
                        onFieldChange("priority", e.target.value as ComplaintPriority)
                      }
                    >
                      <option value="Low">{t("submit.urgencyLow")}</option>
                      <option value="Medium">{t("submit.urgencyMedium")}</option>
                      <option value="High">{t("submit.urgencyHigh")}</option>
                      <option value="Critical">{t("submit.urgencyCritical")}</option>
                    </SelectInput>
                  </FormField>
                  {renderSuggestion("priority")}
                </div>

                <div>
                  <FormField
                    id="complaint-description"
                    label={t("submit.descLabel")}
                    required
                    hint={t("submit.descHint", { count: draft.description.length })}
                    error={errors.description}
                  >
                    <TextArea
                      id="complaint-description"
                      value={draft.description}
                      onChange={(e) => {
                        onFieldChange("description", e.target.value);
                        if (e.target.value.trim().length >= 20) clearFieldError("description");
                      }}
                      maxLength={5000}
                      rows={5}
                      placeholder={t("submit.descPlaceholder")}
                      required
                    />
                  </FormField>
                  {renderSuggestion("description")}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FormField
                      id="complaint-duration"
                      label={`${t("aiIntake.fieldDuration")} ${t("common.optional")}`}
                    >
                      <TextInput
                        id="complaint-duration"
                        value={draft.duration}
                        onChange={(e) => onFieldChange("duration", e.target.value)}
                        maxLength={200}
                        placeholder={t("aiIntake.durationPlaceholder")}
                      />
                    </FormField>
                    {renderSuggestion("duration")}
                  </div>

                  <div>
                    <FormField
                      id="complaint-impact"
                      label={`${t("aiIntake.fieldImpact")} ${t("common.optional")}`}
                    >
                      <TextInput
                        id="complaint-impact"
                        value={draft.impact}
                        onChange={(e) => onFieldChange("impact", e.target.value)}
                        maxLength={400}
                        placeholder={t("aiIntake.impactPlaceholder")}
                      />
                    </FormField>
                    {renderSuggestion("impact")}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
              <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-info-soft font-mono text-xs font-bold text-info-text ring-1 ring-info-ring">
                  02
                </span>
                <div>
                  <h3 className="text-base font-semibold text-fg">{t("submit.section2Title")}</h3>
                  <p className="text-xs text-fg-muted">{t("submit.section2Desc")}</p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FormField
                      id="complaint-taluka"
                      label={`${t("submit.talukaLabel")} ${t("common.optional")}`}
                      hint={t("submit.talukaHint")}
                    >
                      <SelectInput
                        id="complaint-taluka"
                        value={draft.taluka}
                        onChange={(e) => onFieldChange("taluka", e.target.value)}
                      >
                        <option value="">{t("submit.talukaPlaceholder")}</option>
                        {policyOptions.talukas.map((item) => (
                          <option key={item} value={item}>
                            {localizeTaluka(item, locale)}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    {renderSuggestion("taluka")}
                  </div>

                  <div>
                    <FormField
                      id="complaint-ward"
                      label={t("submit.wardLabel")}
                      required
                      error={errors.ward}
                    >
                      <SelectInput
                        id="complaint-ward"
                        value={draft.ward}
                        onChange={(e) => {
                          onFieldChange("ward", e.target.value);
                          if (e.target.value) clearFieldError("ward");
                        }}
                        required
                      >
                        {WARD_OPTIONS.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    {renderSuggestion("ward")}
                  </div>
                </div>

                <div>
                  <FormField id="complaint-landmark" label={t("submit.landmarkLabel")}>
                    <TextInput
                      id="complaint-landmark"
                      value={draft.landmark}
                      onChange={(e) => onFieldChange("landmark", e.target.value)}
                      placeholder={t("submit.landmarkPlaceholder")}
                    />
                  </FormField>
                  {renderSuggestion("landmark")}
                </div>

                <div>
                  <CurrentLocationInput
                    id="complaint-location"
                    label={t("submit.addressLabel")}
                    value={draft.location}
                    onChange={(val) => {
                      onFieldChange("location", val);
                      if (val.trim().length >= 4) clearFieldError("location");
                    }}
                    coordinates={geoCoords}
                    onCoordinatesChange={onGeoCoordsChange}
                    onResolvedLocation={handleResolvedLocation}
                    autoTrigger
                    placeholder={t("submit.addressPlaceholder")}
                    error={errors.location}
                    required
                  />
                  {renderSuggestion("location")}
                </div>

                <div className="pt-1">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                    <MapPin className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                    {t("submit.mapPreviewLabel")}
                  </p>
                  <LocationPreviewMap
                    lat={selectedCoords.lat}
                    lng={selectedCoords.lng}
                    label={draft.location.trim() || draft.ward}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
              <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning-soft font-mono text-xs font-bold text-warning-text ring-1 ring-warning-ring">
                  03
                </span>
                <div>
                  <h3 className="text-base font-semibold text-fg">
                    {t("submit.section3Title")}{" "}
                    <span className="font-normal text-fg-muted">{t("common.optional")}</span>
                  </h3>
                  <p className="text-xs text-fg-muted">{t("submit.section3Desc")}</p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`rounded-xl border border-dashed transition-colors ${
                    dragging
                      ? "border-brand-500 bg-accent-soft/70"
                      : "border-border-strong bg-surface-elevated/60"
                  }`}
                >
                  <input
                    id="evidence-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />

                  {files.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-info-text ring-1 ring-border-subtle">
                        <Paperclip className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="mt-3 text-sm font-semibold text-fg">
                        {t("submit.filePickerTitle")}
                      </span>
                      <span className="mt-1 text-xs text-fg-muted">
                        JPG, PNG, WebP, or PDF · Metadata &amp; AI authenticity check ({files.length}/{MAX_FILES})
                      </span>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <label
                          htmlFor="evidence-input"
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 text-xs font-semibold text-fg shadow-xs transition-colors hover:border-brand-500 hover:text-brand-600"
                        >
                          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                          Choose Files
                        </label>
                        <button
                          type="button"
                          onClick={() => setCameraOpen(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-700"
                        >
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                          Take Photo (Camera)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 sm:p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                          <Paperclip className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                          <span>
                            Attached Evidence ({files.length}/{MAX_FILES})
                          </span>
                          {isAnalyzingAny && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-medium text-info-text">
                              <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
                              Analyzing metadata &amp; AI...
                            </span>
                          )}
                        </div>
                        {files.length < MAX_FILES && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCameraOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                            >
                              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                              Take Photo
                            </button>
                            <label
                              htmlFor="evidence-input"
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-brand-500 hover:text-brand-600"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add More
                            </label>
                          </div>
                        )}
                      </div>

                      <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
                        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-border-subtle bg-surface-elevated/80 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
                              <th className="px-3 py-2.5">Preview</th>
                              <th className="px-3 py-2.5">File &amp; Camera Info</th>
                              <th className="px-3 py-2.5">Location &amp; Time</th>
                              <th className="px-3 py-2.5">AI / Origin Check</th>
                              <th className="px-3 py-2.5 text-right">Remove</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border-subtle">
                            {files.map((file) => {
                              const meta = file.metadata;
                              const ai = meta?.aiAnalysis;
                              const imgSrc = file.previewUrl || file.previewDataUrl;
                              const cameraLabel = [meta?.cameraMake, meta?.cameraModel]
                                .filter(Boolean)
                                .join(" ");
                              const opticsLabel = [
                                meta?.fNumber,
                                meta?.exposureTime,
                                meta?.iso ? `ISO ${meta.iso}` : null,
                                meta?.focalLength,
                              ]
                                .filter(Boolean)
                                .join(" · ");
                              const dimensions =
                                meta?.width && meta?.height
                                  ? `${meta.width}×${meta.height}px${meta.megapixels ? ` (${meta.megapixels})` : ""}`
                                  : null;
                              const timeDisplay =
                                meta?.dateTimeOriginal ||
                                (meta?.lastModifiedIso
                                  ? new Date(meta.lastModifiedIso).toLocaleString("en-IN", {
                                      dateStyle: "medium",
                                      timeStyle: "short",
                                    })
                                  : null);
                              const gpsDisplay = meta?.exifGps
                                ? meta.exifGps.resolvedAddress ||
                                  `${meta.exifGps.lat.toFixed(4)}, ${meta.exifGps.lng.toFixed(4)}`
                                : null;

                              return (
                                <tr
                                  key={file.id}
                                  className="align-middle transition-colors hover:bg-surface-elevated/40"
                                >
                                  <td className="w-16 px-3 py-2.5">
                                    {imgSrc ? (
                                      <button
                                        type="button"
                                        onClick={() => setLightboxFile(file)}
                                        className="group relative block h-12 w-12 overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated"
                                        title="Click to inspect full photo & metadata"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={imgSrc}
                                          alt={file.name}
                                          className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                        />
                                      </button>
                                    ) : file.type === "application/pdf" ? (
                                      <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-info-text">
                                        <FileText className="h-5 w-5" aria-hidden="true" />
                                      </span>
                                    ) : (
                                      <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-info-text">
                                        <FileImage className="h-5 w-5" aria-hidden="true" />
                                      </span>
                                    )}
                                  </td>

                                  <td className="max-w-[210px] px-3 py-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setLightboxFile(file)}
                                      className="block max-w-full truncate text-left font-semibold text-fg hover:text-brand-600 hover:underline"
                                      title="Click to view full extracted metadata"
                                    >
                                      {file.name}
                                    </button>
                                    <p className="mt-0.5 text-[11px] text-fg-muted">
                                      {formatFileSize(file.size)}
                                      {dimensions ? ` · ${dimensions}` : ""}
                                    </p>
                                    {cameraLabel ? (
                                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-fg-secondary">
                                        <Camera className="h-3 w-3 shrink-0 text-info-text" aria-hidden="true" />
                                        <span className="truncate">{cameraLabel}</span>
                                      </p>
                                    ) : meta?.software ? (
                                      <p className="mt-0.5 truncate text-[11px] text-fg-secondary">
                                        Software: {meta.software}
                                      </p>
                                    ) : null}
                                    {opticsLabel && (
                                      <p className="mt-0.5 truncate text-[10px] text-fg-muted">
                                        {opticsLabel}
                                      </p>
                                    )}
                                  </td>

                                  <td className="max-w-[200px] px-3 py-2.5">
                                    <p className="flex items-start gap-1 text-[11px] text-fg-secondary">
                                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-info-text" aria-hidden="true" />
                                      <span className="line-clamp-2">
                                        {gpsDisplay
                                          ? `EXIF: ${gpsDisplay}`
                                          : draft.location.trim()
                                            ? `No photo GPS (Form: ${draft.ward})`
                                            : "No EXIF GPS in image"}
                                      </span>
                                    </p>
                                    <p className="mt-1 flex items-center gap-1 text-[11px] text-fg-muted">
                                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      <span className="truncate">
                                        {timeDisplay
                                          ? meta?.dateTimeOriginal
                                            ? `Taken: ${timeDisplay}`
                                            : `Modified: ${timeDisplay}`
                                          : "Scanning time..."}
                                      </span>
                                    </p>
                                  </td>

                                  <td className="px-3 py-2.5">
                                    {file.analyzing ? (
                                      <span className="inline-flex items-center gap-1.5 rounded-full bg-info-soft px-2.5 py-1 text-[11px] font-medium text-info-text ring-1 ring-info-ring">
                                        <LoaderCircle
                                          className="h-3 w-3 animate-spin"
                                          aria-hidden="true"
                                        />
                                        Checking...
                                      </span>
                                    ) : ai?.verdict === "AI_GENERATED" ? (
                                      <div className="space-y-1">
                                        <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-1 text-[11px] font-semibold text-danger-text ring-1 ring-danger-ring">
                                          <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                                          AI Generated ({ai.confidence}%)
                                        </span>
                                        {ai.detectedTool && (
                                          <p className="text-[10px] text-danger-text/90">
                                            {ai.detectedTool}
                                          </p>
                                        )}
                                      </div>
                                    ) : ai?.verdict === "LIKELY_REAL" ? (
                                      <div className="space-y-1">
                                        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-text ring-1 ring-accent-ring">
                                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                          Authentic Photo ({ai.confidence}%)
                                        </span>
                                      </div>
                                    ) : ai?.verdict === "NOT_APPLICABLE" ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-1 text-[11px] font-medium text-fg-muted ring-1 ring-border-subtle">
                                        Document
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-[11px] font-semibold text-warning-text ring-1 ring-warning-ring">
                                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                        Unverified / No EXIF
                                      </span>
                                    )}
                                  </td>

                                  <td className="px-3 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => removeFile(file.id)}
                                      className="inline-flex rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-danger-soft hover:text-danger-text"
                                      aria-label={t("submit.removeFileAria", { name: file.name })}
                                    >
                                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {hasAiGeneratedEvidence && (
                        <div
                          role="status"
                          className="mt-3 flex items-start gap-2 rounded-lg border border-danger-ring bg-danger-soft px-3 py-2 text-[11px] leading-relaxed text-danger-text"
                        >
                          <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            <strong>AI-Generated Image Detected:</strong> This image was flagged as
                            AI-generated. Its full metadata and AI authenticity report will be shown
                            to the assigned officer on this complaint.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {fileError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{fileError}</span>
                  </div>
                )}
              </div>
            </section>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
              <h3 className="text-base font-semibold text-fg">{t("submit.reviewTitle")}</h3>
              <p className="mt-1 text-xs text-fg-muted">{t("submit.reviewDesc")}</p>

              <dl className="mt-4 space-y-3 border-t border-border-subtle pt-4 text-sm">
                <div>
                  <dt className="text-xs font-medium text-fg-muted">{t("submit.titleLabel")}</dt>
                  <dd className="mt-0.5 font-medium text-fg">
                    {draft.title.trim() || (
                      <span className="text-fg-muted">{t("common.notEnteredYet")}</span>
                    )}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">
                      {t("submit.categoryLabel")}
                    </dt>
                    <dd className="mt-0.5 text-fg-secondary">
                      {draft.category ? tCategory(draft.category) : t("common.unselected")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">
                      {t("complaints.colPriority")}
                    </dt>
                    <dd className="mt-0.5 text-fg-secondary">{tPriority(draft.priority)}</dd>
                  </div>
                </div>
                <div>
                  <dt className="text-xs font-medium text-fg-muted">{t("complaints.ward")}</dt>
                  <dd className="mt-0.5 text-fg-secondary">{draft.ward}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-fg-muted">{t("track.locationLabel")}</dt>
                  <dd className="mt-0.5 text-fg-secondary">
                    {draft.location.trim() || (
                      <span className="text-fg-muted">{t("common.notEnteredYet")}</span>
                    )}
                  </dd>
                </div>
                {draft.duration.trim() && (
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">
                      {t("aiIntake.fieldDuration")}
                    </dt>
                    <dd className="mt-0.5 text-fg-secondary">{draft.duration}</dd>
                  </div>
                )}
                {draft.impact.trim() && (
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">
                      {t("aiIntake.fieldImpact")}
                    </dt>
                    <dd className="mt-0.5 text-fg-secondary">{draft.impact}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs font-medium text-fg-muted">
                    {t("submit.reviewEvidence")}
                  </dt>
                  <dd className="mt-0.5 text-fg-secondary">
                    {files.length === 0
                      ? t("submit.reviewEvidenceNone")
                      : t("submit.reviewEvidenceCount", { count: files.length })}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 rounded-xl border border-info-ring bg-info-soft p-3.5 text-xs leading-relaxed text-fg-secondary">
                <p className="font-semibold text-info-text">{t("submit.preserveTitle")}</p>
                <p className="mt-1">{t("submit.preserveBody")}</p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="mt-5 space-y-2.5">
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting || isAnalyzingAny}
                  className="w-full"
                >
                  {submitting || isAnalyzingAny ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  {submitting
                    ? "Saving to Database..."
                    : isAnalyzingAny
                      ? "Analyzing Evidence..."
                      : t("submit.submitButton")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting}
                  className="w-full"
                  onClick={resetForm}
                >
                  {t("submit.clearButton")}
                </Button>
              </div>

              <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-fg-muted">
                <ShieldAlert
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-solid"
                  aria-hidden="true"
                />
                {t("submit.noApiNote")}
              </p>
            </section>
          </aside>
        </form>
      </div>

      <LiveCameraCaptureDialog
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => addSelectedFiles([file])}
      />

      <Dialog
        open={lightboxFile !== null}
        onClose={() => setLightboxFile(null)}
        title={lightboxFile?.name ?? "Evidence Preview"}
        description={
          lightboxFile
            ? `${formatFileSize(lightboxFile.size)}${
                lightboxFile.metadata?.width && lightboxFile.metadata?.height
                  ? ` · ${lightboxFile.metadata.width}×${lightboxFile.metadata.height}px`
                  : ""
              }`
            : undefined
        }
      >
        {lightboxFile && (
          <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
            {(lightboxFile.previewUrl || lightboxFile.previewDataUrl) && (
              <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={lightboxFile.previewUrl || lightboxFile.previewDataUrl}
                  alt={lightboxFile.name}
                  className="max-h-[300px] w-full object-contain"
                />
              </div>
            )}
            {lightboxFile.metadata && (
              <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody className="divide-y divide-border-subtle">
                    <tr>
                      <th className="w-36 bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                        AI / Origin
                      </th>
                      <td className="px-3 py-2 font-semibold text-fg">
                        {lightboxFile.metadata.aiAnalysis
                          ? `${lightboxFile.metadata.aiAnalysis.label} (${lightboxFile.metadata.aiAnalysis.confidence}%)${
                              lightboxFile.metadata.aiAnalysis.detectedTool
                                ? ` · ${lightboxFile.metadata.aiAnalysis.detectedTool}`
                                : ""
                            }`
                          : "Checking..."}
                      </td>
                    </tr>
                    <tr>
                      <th className="bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                        Photo GPS Location
                      </th>
                      <td className="px-3 py-2 text-fg-secondary">
                        {lightboxFile.metadata.exifGps ? (
                          <span>
                            {lightboxFile.metadata.exifGps.resolvedAddress
                              ? `${lightboxFile.metadata.exifGps.resolvedAddress} `
                              : ""}
                            ({lightboxFile.metadata.exifGps.lat}, {lightboxFile.metadata.exifGps.lng}
                            {lightboxFile.metadata.exifGps.altitudeMeters !== undefined
                              ? `, ${lightboxFile.metadata.exifGps.altitudeMeters}m`
                              : ""}
                            )
                          </span>
                        ) : (
                          "Not embedded in photo EXIF"
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                        Capture / File Time
                      </th>
                      <td className="px-3 py-2 text-fg-secondary">
                        {lightboxFile.metadata.dateTimeOriginal
                          ? `Taken: ${lightboxFile.metadata.dateTimeOriginal}${
                              lightboxFile.metadata.offsetTimeOriginal
                                ? ` (${lightboxFile.metadata.offsetTimeOriginal})`
                                : ""
                            }`
                          : lightboxFile.metadata.lastModifiedIso
                            ? `Modified: ${new Date(lightboxFile.metadata.lastModifiedIso).toLocaleString("en-IN")}`
                            : "Not available"}
                      </td>
                    </tr>
                    <tr>
                      <th className="bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                        Camera &amp; Optics
                      </th>
                      <td className="px-3 py-2 text-fg-secondary">
                        {[
                          [lightboxFile.metadata.cameraMake, lightboxFile.metadata.cameraModel]
                            .filter(Boolean)
                            .join(" "),
                          lightboxFile.metadata.lensModel,
                          lightboxFile.metadata.fNumber,
                          lightboxFile.metadata.exposureTime,
                          lightboxFile.metadata.iso ? `ISO ${lightboxFile.metadata.iso}` : null,
                          lightboxFile.metadata.focalLength,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "No camera EXIF present"}
                      </td>
                    </tr>
                    <tr>
                      <th className="bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                        Image Specs
                      </th>
                      <td className="px-3 py-2 text-fg-secondary">
                        {[
                          lightboxFile.metadata.width && lightboxFile.metadata.height
                            ? `${lightboxFile.metadata.width}×${lightboxFile.metadata.height}px`
                            : null,
                          lightboxFile.metadata.megapixels,
                          lightboxFile.metadata.aspectRatio,
                          lightboxFile.metadata.colorDepth,
                          lightboxFile.metadata.dpi,
                          lightboxFile.metadata.bitsPerPixel,
                        ]
                          .filter(Boolean)
                          .join(" · ") || formatFileSize(lightboxFile.size)}
                      </td>
                    </tr>
                    {lightboxFile.metadata.software && (
                      <tr>
                        <th className="bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                          Software
                        </th>
                        <td className="px-3 py-2 text-fg-secondary">
                          {lightboxFile.metadata.software}
                        </td>
                      </tr>
                    )}
                    {lightboxFile.metadata.sha256Prefix && (
                      <tr>
                        <th className="bg-surface-elevated/70 px-3 py-2 font-medium text-fg-muted">
                          SHA-256 Hash
                        </th>
                        <td className="px-3 py-2 font-mono text-[11px] text-fg-muted">
                          {lightboxFile.metadata.sha256Prefix}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {lightboxFile.metadata?.aiAnalysis?.signals &&
              lightboxFile.metadata.aiAnalysis.signals.length > 0 && (
                <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3 text-xs">
                  <p className="font-semibold text-fg">Forensic Signals:</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-fg-secondary">
                    {lightboxFile.metadata.aiAnalysis.signals.map((sig, i) => (
                      <li key={i}>{sig}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        )}
      </Dialog>

      <Dialog
        open={submittedRecord !== null}
        onClose={() => setSubmittedRecord(null)}
        title="Complaint Registered Successfully"
        description="Your complaint has been saved to PostgreSQL with a unique tracking ID."
      >
        {submittedRecord && (
          <div className="space-y-4 text-sm text-fg-secondary">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-accent-ring bg-accent-soft px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-fg-muted">
                  Unique Ticket ID
                </p>
                <p className="mt-0.5 font-mono text-base font-bold text-accent-text">
                  {getTicketCode(submittedRecord)}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-fg-muted">
                  Ref: {submittedRecord.id}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyTicketId}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-elevated"
              >
                {copiedId ? (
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
              <p className="font-semibold text-fg">{submittedRecord.title}</p>
              <p className="text-fg-muted">
                {tCategory(submittedRecord.category)} · {submittedRecord.ward} ·{" "}
                {tPriority(submittedRecord.priority)}
              </p>
              <p className="text-fg-secondary">
                Assigned Department:{" "}
                <span className="font-medium text-fg">{submittedRecord.department}</span>
              </p>
              {policy?.needsHumanReview && (
                <p className="pt-1 font-semibold text-warning-text">
                  {t("aiIntake.humanReviewBadge")}
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-1">
              <Button type="button" variant="secondary" onClick={resetForm}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Submit Another
              </Button>
              <Button
                href={`/track?id=${encodeURIComponent(getTicketCode(submittedRecord))}`}
                variant="primary"
              >
                {t("submit.dialogTrack")}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
