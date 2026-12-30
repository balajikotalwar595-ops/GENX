"use client";

import { useState, type FormEvent } from "react";
import { PencilLine, UserRound } from "lucide-react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, SelectInput, TextInput } from "@/components/ui/FormField";
import { WARD_OPTIONS } from "@/data/dashboard";
import { useI18n } from "@/i18n/provider";

interface PersonalInfoDraft {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  ward: string;
}

const EMPTY_DRAFT: PersonalInfoDraft = {
  fullName: "",
  email: "",
  phone: "",
  address: "",
  ward: "",
};

/**
 * Personal Information section placed inside Settings.
 * Displays no fictional authenticated user data and performs no backend persistence.
 */
export default function PersonalInfoSection() {
  const { t } = useI18n();
  const [editing, setEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState<PersonalInfoDraft>(EMPTY_DRAFT);
  const [noticeOpen, setNoticeOpen] = useState<boolean>(false);

  const updateField = (key: keyof PersonalInfoDraft, value: string): void => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleCancel = (): void => {
    setDraft(EMPTY_DRAFT);
    setEditing(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setNoticeOpen(true);
  };

  return (
    <>
      <section
        id="personal-information"
        className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
        aria-labelledby="personal-info-heading"
      >
        <div className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <UserRound className="h-4 w-4 shrink-0 text-info-text" aria-hidden="true" />
              <h3 id="personal-info-heading" className="text-base font-semibold text-fg">
                {t("settings.personalInfoTitle")}
              </h3>
              <span className="rounded-full border border-warning-ring bg-warning-soft px-2.5 py-0.5 text-[11px] font-medium text-warning-text">
                {t("settings.personalInfoBadge")}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              {t("settings.personalInfoDesc")}
            </p>
          </div>

          {!editing && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setEditing(true)}
              className="w-full sm:w-auto"
            >
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              {t("settings.editProfileBtn")}
            </Button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="settings-full-name" label={t("settings.fullNameLabel")}>
              <TextInput
                id="settings-full-name"
                value={draft.fullName}
                onChange={(e) => updateField("fullName", e.target.value)}
                placeholder={t("settings.fullNamePlaceholder")}
                disabled={!editing}
                autoComplete="name"
              />
            </FormField>

            <FormField id="settings-email" label={t("settings.emailLabel")}>
              <TextInput
                id="settings-email"
                type="email"
                value={draft.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder={t("settings.emailPlaceholder")}
                disabled={!editing}
                autoComplete="email"
              />
            </FormField>

            <FormField id="settings-phone" label={t("settings.phoneLabel")}>
              <TextInput
                id="settings-phone"
                type="tel"
                value={draft.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                placeholder={t("settings.phonePlaceholder")}
                disabled={!editing}
                autoComplete="tel"
              />
            </FormField>

            <FormField id="settings-ward" label={t("settings.wardLabel")}>
              <SelectInput
                id="settings-ward"
                value={draft.ward}
                onChange={(e) => updateField("ward", e.target.value)}
                disabled={!editing}
              >
                <option value="">{t("settings.wardPlaceholder")}</option>
                {WARD_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              id="settings-address"
              label={t("settings.addressLabel")}
              className="sm:col-span-2"
            >
              <TextInput
                id="settings-address"
                value={draft.address}
                onChange={(e) => updateField("address", e.target.value)}
                placeholder={t("settings.addressPlaceholder")}
                disabled={!editing}
                autoComplete="street-address"
              />
            </FormField>
          </div>

          <div className="flex flex-col gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-fg-muted">
              {editing ? t("settings.personalInfoEditNote") : t("settings.personalInfoLockedNote")}
            </p>

            {editing && (
              <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                <Button type="button" variant="secondary" size="sm" onClick={handleCancel}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  {t("common.savePreview")}
                </Button>
              </div>
            )}
          </div>
        </form>
      </section>

      <Dialog
        open={noticeOpen}
        onClose={() => setNoticeOpen(false)}
        title={t("settings.personalInfoDialogTitle")}
        description={t("settings.personalInfoDialogDesc")}
      >
        <p className="text-sm leading-relaxed text-fg-secondary">
          {t("settings.personalInfoDialogBody")}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <Button variant="secondary" onClick={handleCancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={() => setNoticeOpen(false)}>
            {t("common.close")}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
