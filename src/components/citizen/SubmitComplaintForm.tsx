"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileImage,
  FileText,
  LoaderCircle,
  MapPin,
  Paperclip,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, SelectInput, TextArea, TextInput } from "@/components/ui/FormField";
import CurrentLocationInput, { type GeoCoordinates } from "@/components/ui/CurrentLocationInput";
import LocationPreviewMap from "./LocationPreviewMap";
import { COMPLAINT_CATEGORIES, WARD_OPTIONS } from "@/data/dashboard";
import { createComplaintViaApi, getTicketCode } from "@/lib/complaintStore";
import { formatFileSize } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  EvidencePreview,
} from "@/types/dashboard";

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

interface SelectedEvidenceFile {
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

export default function SubmitComplaintForm() {
  const { t, tCategory, tPriority } = useI18n();
  const { user } = useAuth();
  const [title, setTitle] = useState<string>("");
  const [category, setCategory] = useState<ComplaintCategory | "">("");
  const [priority, setPriority] = useState<ComplaintPriority>("Medium");
  const [description, setDescription] = useState<string>("");
  const [ward, setWard] = useState<string>(WARD_OPTIONS[4]);
  const [location, setLocation] = useState<string>("");
  const [landmark, setLandmark] = useState<string>("");
  const [geoCoords, setGeoCoords] = useState<GeoCoordinates | null>(null);
  const [files, setFiles] = useState<SelectedEvidenceFile[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<boolean>(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<ComplaintDetail | null>(null);
  const [copiedId, setCopiedId] = useState<boolean>(false);
  const filesRef = useRef<SelectedEvidenceFile[]>([]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Revoke any object URLs on unmount to avoid memory leaks.
  useEffect(() => {
    return () => {
      for (const file of filesRef.current) {
        if (file.previewUrl) URL.revokeObjectURL(file.previewUrl);
      }
    };
  }, []);

  const selectedCoords = geoCoords ?? WARD_COORDS[ward] ?? { lat: 19.076, lng: 72.8777 };

  const addSelectedFiles = (incoming: File[]): void => {
    setFileError(null);
    if (incoming.length === 0) return;

    const remainingSlots = MAX_FILES - files.length;
    if (remainingSlots <= 0) {
      setFileError(`Maximum ${MAX_FILES} files allowed.`);
      return;
    }

    const rejectedReasons: string[] = [];
    const accepted: SelectedEvidenceFile[] = [];

    for (const file of incoming) {
      if (accepted.length >= remainingSlots) {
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
      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        previewUrl: isImage ? URL.createObjectURL(file) : undefined,
      });
    }

    if (accepted.length > 0) {
      setFiles((prev) => [...prev, ...accepted].slice(0, MAX_FILES));
    }
    if (rejectedReasons.length > 0) {
      setFileError(rejectedReasons[0]);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    addSelectedFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const handleDragOver = (event: DragEvent<HTMLLabelElement>): void => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLLabelElement>): void => {
    event.preventDefault();
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>): void => {
    event.preventDefault();
    setDragging(false);
    addSelectedFiles(Array.from(event.dataTransfer.files ?? []));
  };

  const removeFile = (id: string): void => {
    setFileError(null);
    setFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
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
    if (title.trim().length < 5) next.title = t("submit.errTitle");
    if (!category) next.category = t("submit.errCategory");
    if (description.trim().length < 20) next.description = t("submit.errDesc");
    if (!ward) next.ward = t("submit.errWard");
    if (location.trim().length < 4) next.location = t("submit.errLocation");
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
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      focusFirstError(validationErrors);
      return;
    }

    const evidence: EvidencePreview[] = files.map((file) => ({
      id: file.id,
      fileName: file.name,
      kind: file.type.startsWith("image/") ? "Photo" : "Document",
      sizeLabel: formatFileSize(file.size),
      note: "Attached by citizen during complaint submission.",
    }));

    setSubmitting(true);
    try {
      const created = await createComplaintViaApi({
        title,
        category: category as ComplaintCategory,
        priority,
        description,
        ward,
        location,
        landmark,
        coordinates: { lat: selectedCoords.lat, lng: selectedCoords.lng },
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
    for (const file of files) {
      if (file.previewUrl) URL.revokeObjectURL(file.previewUrl);
    }
    setTitle("");
    setCategory("");
    setPriority("Medium");
    setDescription("");
    setWard(WARD_OPTIONS[4]);
    setLocation("");
    setLandmark("");
    setGeoCoords(null);
    setFiles([]);
    setFileError(null);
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

  return (
    <>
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
              <FormField
                id="complaint-title"
                label={t("submit.titleLabel")}
                required
                hint={t("submit.titleHint")}
                error={errors.title}
              >
                <TextInput
                  id="complaint-title"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (e.target.value.trim().length >= 5) clearFieldError("title");
                  }}
                  maxLength={160}
                  placeholder={t("submit.titlePlaceholder")}
                  required
                />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  id="complaint-category"
                  label={t("submit.categoryLabel")}
                  required
                  error={errors.category}
                >
                  <SelectInput
                    id="complaint-category"
                    value={category}
                    onChange={(e) => {
                      const val = e.target.value as ComplaintCategory | "";
                      setCategory(val);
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

                <FormField
                  id="complaint-priority"
                  label={t("submit.urgencyLabel")}
                  hint={t("submit.urgencyHint")}
                >
                  <SelectInput
                    id="complaint-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                  >
                    <option value="Low">{t("submit.urgencyLow")}</option>
                    <option value="Medium">{t("submit.urgencyMedium")}</option>
                    <option value="High">{t("submit.urgencyHigh")}</option>
                    <option value="Critical">{t("submit.urgencyCritical")}</option>
                  </SelectInput>
                </FormField>
              </div>

              <FormField
                id="complaint-description"
                label={t("submit.descLabel")}
                required
                hint={t("submit.descHint", { count: description.length })}
                error={errors.description}
              >
                <TextArea
                  id="complaint-description"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (e.target.value.trim().length >= 20) clearFieldError("description");
                  }}
                  maxLength={5000}
                  rows={5}
                  placeholder={t("submit.descPlaceholder")}
                  required
                />
              </FormField>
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
                <FormField
                  id="complaint-ward"
                  label={t("submit.wardLabel")}
                  required
                  error={errors.ward}
                >
                  <SelectInput
                    id="complaint-ward"
                    value={ward}
                    onChange={(e) => {
                      setWard(e.target.value);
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

                <FormField id="complaint-landmark" label={t("submit.landmarkLabel")}>
                  <TextInput
                    id="complaint-landmark"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder={t("submit.landmarkPlaceholder")}
                  />
                </FormField>
              </div>

              <CurrentLocationInput
                id="complaint-location"
                label={t("submit.addressLabel")}
                value={location}
                onChange={(val) => {
                  setLocation(val);
                  if (val.trim().length >= 4) clearFieldError("location");
                }}
                coordinates={geoCoords}
                onCoordinatesChange={setGeoCoords}
                placeholder={t("submit.addressPlaceholder")}
                error={errors.location}
                required
              />

              <div className="pt-1">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                  <MapPin className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                  {t("submit.mapPreviewLabel")}
                </p>
                <LocationPreviewMap
                  lat={selectedCoords.lat}
                  lng={selectedCoords.lng}
                  label={location.trim() || ward}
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
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition-colors ${
                  dragging
                    ? "border-brand-500 bg-accent-soft/70"
                    : "border-border-strong bg-surface-elevated/60 hover:border-brand-500 hover:bg-accent-soft/40"
                }`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-info-text ring-1 ring-border-subtle">
                  <Paperclip className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="mt-3 text-sm font-semibold text-fg">
                  {t("submit.filePickerTitle")}
                </span>
                <span className="mt-1 text-xs text-fg-muted">
                  {t("submit.filePickerHint")} ({files.length}/{MAX_FILES})
                </span>
                <input
                  id="evidence-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {fileError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fileError}</span>
                </div>
              )}

              {files.length > 0 && (
                <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
                  {files.map((file) => (
                    <li key={file.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {file.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={file.previewUrl}
                            alt={file.name}
                            className="h-10 w-10 shrink-0 rounded-lg border border-border-subtle object-cover"
                          />
                        ) : file.type === "application/pdf" ? (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-elevated text-info-text">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </span>
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-elevated text-info-text">
                            <FileImage className="h-4 w-4" aria-hidden="true" />
                          </span>
                        )}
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
                  {title.trim() || (
                    <span className="text-fg-muted">{t("common.notEnteredYet")}</span>
                  )}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs font-medium text-fg-muted">{t("submit.categoryLabel")}</dt>
                  <dd className="mt-0.5 text-fg-secondary">
                    {category ? tCategory(category) : t("common.unselected")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-fg-muted">{t("complaints.colPriority")}</dt>
                  <dd className="mt-0.5 text-fg-secondary">{tPriority(priority)}</dd>
                </div>
              </div>
              <div>
                <dt className="text-xs font-medium text-fg-muted">{t("complaints.ward")}</dt>
                <dd className="mt-0.5 text-fg-secondary">{ward}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-fg-muted">{t("track.locationLabel")}</dt>
                <dd className="mt-0.5 text-fg-secondary">
                  {location.trim() || (
                    <span className="text-fg-muted">{t("common.notEnteredYet")}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-fg-muted">{t("submit.reviewEvidence")}</dt>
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
              <Button type="submit" size="lg" disabled={submitting} className="w-full">
                {submitting ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                {submitting ? "Saving to Database..." : t("submit.submitButton")}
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

      <Dialog
        open={submittedRecord !== null}
        onClose={() => setSubmittedRecord(null)}
        title="Complaint Registered Successfully"
        description="Your complaint has been saved with a unique tracking ID."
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

            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs space-y-1.5">
              <p className="font-semibold text-fg">{submittedRecord.title}</p>
              <p className="text-fg-muted">
                {tCategory(submittedRecord.category)} · {submittedRecord.ward} ·{" "}
                {tPriority(submittedRecord.priority)}
              </p>
              <p className="text-fg-secondary">
                Assigned Department:{" "}
                <span className="font-medium text-fg">{submittedRecord.department}</span>
              </p>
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
