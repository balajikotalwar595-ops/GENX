"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { CheckCircle2, FileImage, MapPin, Paperclip, ShieldAlert, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, SelectInput, TextArea, TextInput } from "@/components/ui/FormField";
import CurrentLocationInput, { type GeoCoordinates } from "@/components/ui/CurrentLocationInput";
import LocationPreviewMap from "./LocationPreviewMap";
import { COMPLAINT_CATEGORIES, WARD_OPTIONS } from "@/data/dashboard";
import { formatFileSize } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintCategory, ComplaintPriority } from "@/types/dashboard";

const WARD_COORDS: Record<string, { lat: number; lng: number }> = {
  "Ward 3 – Civil Lines": { lat: 19.086, lng: 72.874 },
  "Ward 5 – Shivaji Nagar": { lat: 19.0795, lng: 72.868 },
  "Ward 7 – Lakeview": { lat: 19.0825, lng: 72.885 },
  "Ward 9 – Station Road": { lat: 19.065, lng: 72.881 },
  "Ward 12 – Sector 12": { lat: 19.076, lng: 72.8777 },
  "Ward 14 – MG Road": { lat: 19.069, lng: 72.871 },
};

interface SelectedEvidenceFile {
  id: string;
  name: string;
  type: string;
  size: number;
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
  const [title, setTitle] = useState<string>("");
  const [category, setCategory] = useState<ComplaintCategory | "">("");
  const [priority, setPriority] = useState<ComplaintPriority>("Medium");
  const [description, setDescription] = useState<string>("");
  const [ward, setWard] = useState<string>(WARD_OPTIONS[4]);
  const [location, setLocation] = useState<string>("");
  const [landmark, setLandmark] = useState<string>("");
  const [geoCoords, setGeoCoords] = useState<GeoCoordinates | null>(null);
  const [files, setFiles] = useState<SelectedEvidenceFile[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [reviewDialogOpen, setReviewDialogOpen] = useState<boolean>(false);

  const selectedCoords = geoCoords ?? WARD_COORDS[ward] ?? { lat: 19.076, lng: 72.8777 };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;
    const mapped: SelectedEvidenceFile[] = selected.slice(0, 4).map((file, idx) => ({
      id: `${file.name}-${file.size}-${idx}`,
      name: file.name,
      type: file.type || "unknown",
      size: file.size,
    }));
    setFiles((prev) => [...prev, ...mapped].slice(0, 4));
    event.target.value = "";
  };

  const removeFile = (id: string): void => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;
    setReviewDialogOpen(true);
  };

  const resetForm = (): void => {
    setTitle("");
    setCategory("");
    setPriority("Medium");
    setDescription("");
    setWard(WARD_OPTIONS[4]);
    setLocation("");
    setLandmark("");
    setGeoCoords(null);
    setFiles([]);
    setErrors({});
    setReviewDialogOpen(false);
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
                  onChange={(e) => setTitle(e.target.value)}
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
                    onChange={(e) => setCategory(e.target.value as ComplaintCategory | "")}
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
                  onChange={(e) => setDescription(e.target.value)}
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
                    onChange={(e) => setWard(e.target.value)}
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
                onChange={setLocation}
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
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-solid" aria-hidden="true" />
              {t("submit.noApiNote")}
            </p>
          </section>
        </aside>
      </form>

      <Dialog
        open={reviewDialogOpen}
        onClose={() => setReviewDialogOpen(false)}
        title={t("submit.dialogTitle")}
        description={t("submit.dialogDesc")}
      >
        <div className="space-y-4 text-sm text-fg-secondary">
          <p className="leading-relaxed">{t("submit.dialogBody")}</p>
          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
            <p className="font-semibold text-fg">{title}</p>
            <p className="mt-1 text-fg-muted">
              {category ? tCategory(category) : ""} · {ward} · {tPriority(priority)}
            </p>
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
