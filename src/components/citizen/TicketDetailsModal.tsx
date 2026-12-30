"use client";

import { useState } from "react";
import { Check, Copy, FileImage, FileText, MapPin, Ticket } from "lucide-react";
import StatusBadge from "@/components/dashboard/StatusBadge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import PriorityBadge from "@/components/ui/PriorityBadge";
import StatusTimeline from "@/components/ui/StatusTimeline";
import { useI18n } from "@/i18n/provider";
import { getTicketCode } from "@/lib/complaintStore";
import { formatDate } from "@/lib/format";
import type { ComplaintDetail } from "@/types/dashboard";

interface TicketDetailsModalProps {
  complaint: ComplaintDetail | null;
  onClose: () => void;
}

export default function TicketDetailsModal({ complaint, onClose }: TicketDetailsModalProps) {
  const { tCategory, tPriority, locale } = useI18n();
  const [copied, setCopied] = useState<boolean>(false);

  if (!complaint) return null;

  const ticketCode = getTicketCode(complaint);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(ticketCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <Dialog
      open={Boolean(complaint)}
      onClose={onClose}
      title={`Ticket ${ticketCode}`}
      description={`Complete complaint record · Ref ${complaint.id}`}
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-sm text-fg-secondary">
        {/* Unique Ticket ID banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-ring bg-accent-soft px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Unique Ticket ID
              </p>
              <p className="font-mono text-sm font-bold text-accent-text">{ticketCode}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge status={complaint.status} />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-elevated"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        {/* Title & Full Description */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-fg">{complaint.title}</h4>
            <PriorityBadge priority={complaint.priority} />
          </div>
          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-fg-secondary">
            {complaint.description}
          </p>
        </div>

        {/* All structured fields */}
        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-fg-muted">Reference ID</dt>
            <dd className="mt-0.5 font-mono font-semibold text-fg">{complaint.id}</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Category</dt>
            <dd className="mt-0.5 font-medium text-fg">{tCategory(complaint.category)}</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Department</dt>
            <dd className="mt-0.5 font-medium text-fg">{complaint.department}</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Priority</dt>
            <dd className="mt-0.5 font-medium text-fg">{tPriority(complaint.priority)}</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Submitted On</dt>
            <dd className="mt-0.5 font-medium text-fg">
              {formatDate(complaint.submittedOn, locale)}
              {complaint.submittedAt ? ` · ${complaint.submittedAt}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-fg-muted">Last Updated</dt>
            <dd className="mt-0.5 font-medium text-fg">
              {formatDate(complaint.updatedOn, locale)}
            </dd>
          </div>
          {(complaint.submittedByName || complaint.submittedByEmail) && (
            <div className="sm:col-span-2">
              <dt className="text-fg-muted">Submitted By</dt>
              <dd className="mt-0.5 font-medium text-fg">
                {complaint.submittedByName || complaint.submittedByEmail}
                {complaint.submittedByName && complaint.submittedByEmail
                  ? ` (${complaint.submittedByEmail})`
                  : ""}
              </dd>
            </div>
          )}
          <div className="sm:col-span-2">
            <dt className="text-fg-muted">Location & Ward</dt>
            <dd className="mt-0.5 flex items-start gap-1.5 font-medium text-fg">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info-text" aria-hidden="true" />
              <span>
                {complaint.location}
                {complaint.landmark ? ` (Near ${complaint.landmark})` : ""} — {complaint.ward}
              </span>
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-fg-muted">GPS Coordinates</dt>
            <dd className="mt-0.5 font-mono text-fg">
              {complaint.coordinates.lat.toFixed(5)}, {complaint.coordinates.lng.toFixed(5)}
            </dd>
          </div>
        </dl>

        {/* Evidence */}
        {complaint.evidence.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-fg">
              Attached Evidence ({complaint.evidence.length})
            </p>
            <ul className="space-y-1.5">
              {complaint.evidence.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-xs"
                >
                  {ev.kind === "Photo" ? (
                    <FileImage className="h-3.5 w-3.5 shrink-0 text-info-text" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-info-text" aria-hidden="true" />
                  )}
                  <span className="truncate font-medium text-fg">{ev.fileName}</span>
                  <span className="ml-auto shrink-0 text-fg-muted">{ev.sizeLabel}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Status Timeline */}
        <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
          <p className="mb-3 text-xs font-semibold text-fg">Workflow Timeline</p>
          <StatusTimeline entries={complaint.timeline} />
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button
            href={`/track?id=${encodeURIComponent(ticketCode)}`}
            variant="primary"
            size="sm"
          >
            Track This Ticket
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
