"use client";

import { useState, type FormEvent } from "react";
import { ClipboardPen } from "lucide-react";
import Button from "@/components/ui/Button";
import { FormField, TextArea } from "@/components/ui/FormField";
import { useI18n } from "@/i18n/provider";

interface ResolutionNotesPanelProps {
  initialNotes: string[];
}

export default function ResolutionNotesPanel({ initialNotes }: ResolutionNotesPanelProps) {
  const { t } = useI18n();
  const [notes, setNotes] = useState<string[]>(initialNotes);
  const [draft, setDraft] = useState<string>("");

  const handleAddNote = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    setNotes((prev) => [cleaned, ...prev]);
    setDraft("");
  };

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div className="flex items-center gap-2">
          <ClipboardPen className="h-4 w-4 text-info-text" aria-hidden="true" />
          <h3 className="text-base font-semibold text-fg">{t("officer.notesTitle")}</h3>
        </div>
        <span className="rounded-full border border-warning-ring bg-warning-soft px-2.5 py-0.5 text-[11px] font-medium text-warning-text">
          {t("officer.notesNotPersisted")}
        </span>
      </div>

      <form onSubmit={handleAddNote} className="mt-4 space-y-3">
        <FormField
          id="resolution-note-input"
          label={t("officer.notesInputLabel")}
          hint={t("officer.notesInputHint")}
        >
          <TextArea
            id="resolution-note-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            placeholder={t("officer.notesPlaceholder")}
          />
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!draft.trim()}>
            {t("officer.notesAddBtn")}
          </Button>
        </div>
      </form>

      <div className="mt-5 space-y-2.5 border-t border-border-subtle pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
          {t("officer.notesHistory", { count: notes.length })}
        </p>
        {notes.length === 0 ? (
          <p className="text-xs text-fg-muted">{t("officer.notesEmpty")}</p>
        ) : (
          <ul className="space-y-2">
            {notes.map((note, idx) => (
              <li
                key={`${idx}-${note.slice(0, 16)}`}
                className="rounded-xl border border-border-subtle bg-surface-elevated p-3 text-xs leading-relaxed text-fg-secondary sm:text-sm"
              >
                {note}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
