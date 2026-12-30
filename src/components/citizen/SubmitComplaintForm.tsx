"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  MapPin,
  Paperclip,
  PhoneCall,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, SelectInput, TextArea, TextInput } from "@/components/ui/FormField";
import CurrentLocationInput, { type GeoCoordinates } from "@/components/ui/CurrentLocationInput";
import LocationPreviewMap from "./LocationPreviewMap";
import { EMERGENCY_NUMBER } from "@/backend/config/temporaryIntakePolicy";
import { COMPLAINT_CATEGORIES, WARD_OPTIONS } from "@/data/dashboard";
import { formatFileSize } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintCategory, ComplaintPriority } from "@/types/dashboard";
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

export interface SelectedEvidenceFile {
  id: string;
  name: string;
  type: string;
  size: number;
  previewUrl?: string;
}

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
  geoCoords: GeoCoordinates | null;
  files: SelectedEvidenceFile[];
  onFieldChange: <K extends IntakeFieldKey>(field: K, value: IntakeDraft[K]) => void;
  onGeoCoordsChange: (coords: GeoCoordinates | null) => void;
  onFilesChange: (files: SelectedEvidenceFile[]) => void;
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
  geoCoords,
  files,
  onFieldChange,
  onGeoCoordsChange,
  onFilesChange,
  onAcceptSuggestion,
  onDismissSuggestion,
  onReset,
}: SubmitComplaintFormProps) {
  const { t, tCategory, tPriority } = useI18n();
  const [errors, setErrors] = useState<FormErrors>({});
  const [reviewDialogOpen, setReviewDialogOpen] = useState<boolean>(false);

  const selectedCoords = geoCoords ?? WARD_COORDS[draft.ward] ?? { lat: 19.076, lng: 72.8777 };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;
    const mapped: SelectedEvidenceFile[] = selected.slice(0, 4).map((file, idx) => ({
      id: `${file.name}-${file.size}-${idx}`,
      name: file.name,
      type: file.type || "unknown",
      size: file.size,
    }));
    onFilesChange([...files, ...mapped].slice(0, 4));
    event.target.value = "";
  };

  const removeFile = (id: string): void => {
    onFilesChange(files.filter((item) => item.id !== id));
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;
    setReviewDialogOpen(true);
  };

  const resetForm = (): void => {
    onReset();
    setErrors({});
    setReviewDialogOpen(false);
  };

  const renderSuggestion = (field: IntakeFieldKey) => {
    const val = pendingSuggestions[field];
    if (!val) return null;
    const display =
      field === "category"
        ? tCategory(val as ComplaintCategory)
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
                      onChange={(e) => onFieldChange("title", e.target.value)}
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
                        onChange={(e) =>
                          onFieldChange("category", e.target.value as ComplaintCategory | "")
                        }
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
                      onChange={(e) => onFieldChange("description", e.target.value)}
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
                      id="complaint-ward"
                      label={t("submit.wardLabel")}
                      required
                      error={errors.ward}
                    >
                      <SelectInput
                        id="complaint-ward"
                        value={draft.ward}
                        onChange={(e) => onFieldChange("ward", e.target.value)}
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
                </div>

                <div>
                  <CurrentLocationInput
                    id="complaint-location"
                    label={t("submit.addressLabel")}
                    value={draft.location}
                    onChange={(value) => onFieldChange("location", value)}
                    coordinates={geoCoords}
                    onCoordinatesChange={onGeoCoordsChange}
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
                <label
                  htmlFor="evidence-input"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface-elevated/60 px-4 py-8 text-center transition-colors hover:border-brand-500 hover:bg-accent-soft/40"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-info-text ring-1 ring-border-subtle">
                    <Paperclip className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="mt-3 text-sm font-semibold text-fg">
                    {t("submit.filePickerTitle")}
                  </span>
                  <span className="mt-1 text-xs text-fg-muted">{t("submit.filePickerHint")}</span>
                  <input
                    id="evidence-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {files.length > 0 && (
                  <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
                    {files.map((file) => (
                      <li key={file.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <FileImage className="h-4 w-4 shrink-0 text-info-text" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-fg">{file.name}</p>
                            <p className="text-xs text-fg-muted">
                              {formatFileSize(file.size)} · {t("submit.fileLocalLabel")}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFile(file.id)}
                          className="rounded-lg p-1.5 text-fg-muted hover:bg-danger-soft hover:text-danger-text"
                          aria-label={t("submit.removeFileAria", { name: file.name })}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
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

              <div className="mt-5 space-y-2.5">
                <Button type="submit" size="lg" className="w-full">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {t("submit.submitButton")}
                </Button>
                <Button variant="secondary" className="w-full" onClick={resetForm}>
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

      <Dialog
        open={reviewDialogOpen}
        onClose={() => setReviewDialogOpen(false)}
        title={t("submit.dialogTitle")}
        description={t("submit.dialogDesc")}
      >
        <div className="space-y-4 text-sm text-fg-secondary">
          <p className="leading-relaxed">{t("submit.dialogBody")}</p>
          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
            <p className="font-semibold text-fg">{draft.title}</p>
            <p className="mt-1 text-fg-muted">
              {draft.category ? tCategory(draft.category) : ""} · {draft.ward} ·{" "}
              {tPriority(draft.priority)}
            </p>
            {policy?.needsHumanReview && (
              <p className="mt-2 font-semibold text-warning-text">
                {t("aiIntake.humanReviewBadge")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setReviewDialogOpen(false)}>
              {t("submit.dialogEdit")}
            </Button>
            <Button href="/track" variant="primary">
              {t("submit.dialogTrack")}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
