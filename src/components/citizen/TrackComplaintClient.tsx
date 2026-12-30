"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  FileImage,
  FileText,
  Layers,
  Link2,
  MapPin,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import StatusBadge from "@/components/dashboard/StatusBadge";
import PriorityBadge from "@/components/ui/PriorityBadge";
import StatusTimeline from "@/components/ui/StatusTimeline";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import {
  COMPLAINTS_UPDATED_EVENT,
  deleteComplaintViaApi,
  fetchComplaintByIdFromApi,
  fetchComplaintsFromApi,
  getTicketCode,
} from "@/lib/complaintStore";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintDetail } from "@/types/dashboard";

interface TrackComplaintClientProps {
  complaints: ComplaintDetail[];
}

function updateTrackQueryParam(id: string): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (id.trim()) {
    url.searchParams.set("id", id.trim());
  } else {
    url.searchParams.delete("id");
  }
  window.history.replaceState({}, "", url.toString());
}

export default function TrackComplaintClient({ complaints }: TrackComplaintClientProps) {
  const { t, tCategory, tPriority, locale } = useI18n();
  const [submittedComplaints, setSubmittedComplaints] = useState<ComplaintDetail[]>([]);
  const [remoteLookupMatch, setRemoteLookupMatch] = useState<ComplaintDetail | null>(null);
  const [inputId, setInputId] = useState<string>("NXC-2026-1048");
  const [searchedId, setSearchedId] = useState<string>("NXC-2026-1048");
  const [copiedId, setCopiedId] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [detailsOpen, setDetailsOpen] = useState<boolean>(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  // Load citizen complaints from PostgreSQL & respect `?id=` query param on mount.
  useEffect(() => {
    let active = true;
    const loadFromDb = async (): Promise<void> => {
      const dbRows = await fetchComplaintsFromApi();
      if (!active) return;
      setSubmittedComplaints(dbRows);

      const params = new URLSearchParams(window.location.search);
      const queryId = params.get("id")?.trim();
      if (queryId) {
        setInputId(queryId);
        setSearchedId(queryId);
        const found = await fetchComplaintByIdFromApi(queryId);
        if (active) setRemoteLookupMatch(found);
      } else if (dbRows.length > 0) {
        const latestTicket = getTicketCode(dbRows[0]);
        setInputId(latestTicket);
        setSearchedId(latestTicket);
      }
    };
    void loadFromDb();

    const onUpdated = (): void => {
      void fetchComplaintsFromApi().then((rows) => {
        if (active) setSubmittedComplaints(rows);
      });
    };
    window.addEventListener(COMPLAINTS_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(COMPLAINTS_UPDATED_EVENT, onUpdated);
    };
  }, []);

  const submittedIdSet = useMemo(
    () => new Set(submittedComplaints.map((c) => c.id)),
    [submittedComplaints],
  );

  const allComplaints = useMemo(() => {
    const seen = new Set<string>();
    const merged: ComplaintDetail[] = [];
    for (const item of [...submittedComplaints, ...complaints]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [submittedComplaints, complaints]);

  const match = useMemo(() => {
    const q = searchedId.trim().toLowerCase();
    if (!q) return undefined;
    // Match by either Complaint ID (NXC-...) or unique algorithmic Ticket ID (TKT-...).
    const localHit =
      allComplaints.find(
        (item) =>
          item.id.toLowerCase() === q || getTicketCode(item).toLowerCase() === q,
      ) ??
      allComplaints.find(
        (item) =>
          item.id.toLowerCase().includes(q) || getTicketCode(item).toLowerCase().includes(q),
      );
    if (localHit) return localHit;
    if (
      remoteLookupMatch &&
      (remoteLookupMatch.id.toLowerCase().includes(q) ||
        getTicketCode(remoteLookupMatch).toLowerCase().includes(q))
    ) {
      return remoteLookupMatch;
    }
    return undefined;
  }, [allComplaints, searchedId, remoteLookupMatch]);

  const isLocalSubmission = match
    ? submittedIdSet.has(match.id) || remoteLookupMatch?.id === match.id
    : false;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const cleaned = inputId.trim();
    setSearchedId(cleaned);
    updateTrackQueryParam(cleaned);
    if (cleaned) {
      const found = await fetchComplaintByIdFromApi(cleaned);
      setRemoteLookupMatch(found);
    } else {
      setRemoteLookupMatch(null);
    }
  };

  const quickPick = (id: string): void => {
    setInputId(id);
    setSearchedId(id);
    setCopiedId(false);
    setCopiedLink(false);
    updateTrackQueryParam(id);
  };

  const clearSearch = (): void => {
    setInputId("");
    setSearchedId("");
    updateTrackQueryParam("");
  };

  const handleCopyId = async (): Promise<void> => {
    if (!match) return;
    try {
      await navigator.clipboard.writeText(match.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyLink = async (): Promise<void> => {
    if (!match || typeof window === "undefined") return;
    try {
      const shareUrl = `${window.location.origin}/track?id=${encodeURIComponent(match.id)}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmDelete = async (): Promise<void> => {
    if (!match || !isLocalSubmission) return;
    setDeleting(true);
    try {
      const ok = await deleteComplaintViaApi(match.id, match.title);
      if (!ok) return;
      const remaining = submittedComplaints.filter((c) => c.id !== match.id);
      setSubmittedComplaints(remaining);
      setRemoteLookupMatch(null);
      setDeleteDialogOpen(false);
      setDetailsOpen(false);

      const nextId = remaining[0] ? getTicketCode(remaining[0]) : "";
      setInputId(nextId);
      setSearchedId(nextId);
      updateTrackQueryParam(nextId);
    } finally {
      setDeleting(false);
    }
  };

  const quickPickItems = useMemo(() => {
    const own = submittedComplaints.slice(0, 3);
    const samples = complaints.slice(0, Math.max(2, 5 - own.length));
    return [...own, ...samples];
  }, [submittedComplaints, complaints]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={inputId}
              onChange={(event) => setInputId(event.target.value)}
              placeholder={t("track.inputPlaceholder")}
              aria-label={t("track.inputAria")}
              className="h-11 w-full rounded-lg border border-border-subtle bg-surface-elevated pl-10 pr-9 font-mono text-sm text-fg placeholder:font-sans placeholder:text-fg-muted focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-3 focus:ring-brand-500/20"
            />
            {inputId && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={t("common.clearSearch")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-fg-muted hover:bg-surface hover:text-fg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <Button type="submit" size="lg" className="w-full sm:w-auto">
            {t("track.submitBtn")}
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-fg-muted">{t("track.sampleIds")}</span>
          {quickPickItems.map((item) => {
            const active = match?.id === item.id;
            const isYours = submittedIdSet.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => quickPick(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-brand-600 bg-accent-soft text-accent-text"
                    : "border-info-ring bg-info-soft text-info-text hover:opacity-85"
                }`}
              >
                {item.id}
                {isYours && (
                  <span className="rounded bg-brand-600 px-1 py-0.2 font-sans text-[9px] font-semibold text-white">
                    New
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {!match ? (
        <section className="flex min-h-[240px] items-center justify-center rounded-2xl border border-border-subtle bg-surface p-8 text-center shadow-card">
          <p className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Complaint Not Found
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs font-semibold text-info-text">{match.id}</p>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-fg"
                    title="Copy Complaint ID"
                  >
                    {copiedId ? (
                      <>
                        <Check className="h-3 w-3 text-accent-text" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy ID
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-fg"
                    title="Copy tracking link"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3 w-3 text-accent-text" aria-hidden="true" />
                        Link Copied
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        Copy Link
                      </>
                    )}
                  </button>
                </div>
                <h3 className="mt-1.5 text-lg font-semibold text-fg">{match.title}</h3>
                <p className="mt-1 text-xs text-fg-muted">
                  {t("track.submittedUpdated", {
                    submitted: formatDate(match.submittedOn, locale),
                    updated: formatDate(match.updatedOn, locale),
                  })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={match.priority} />
                <StatusBadge status={match.status} />
                <span className="inline-flex items-center rounded-md border border-accent-ring bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent-text">
                  {getTicketCode(match)}
                </span>
              </div>
            </div>

            {/* Complete complaint details tied to this unique ID */}
            <div className="mt-5 rounded-xl border border-border-subtle bg-surface-elevated/60 p-4 text-xs space-y-3">
              <div>
                <p className="font-semibold text-fg">Description</p>
                <p className="mt-1 whitespace-pre-line leading-relaxed text-fg-secondary">
                  {match.description}
                </p>
              </div>

              <dl className="grid grid-cols-1 gap-3 border-t border-border-subtle pt-3 sm:grid-cols-2">
                {(match.submittedByName || match.submittedByEmail) && (
                  <div>
                    <dt className="text-fg-muted">Submitted By</dt>
                    <dd className="mt-0.5 font-medium text-fg">
                      {match.submittedByName || match.submittedByEmail}
                      {match.submittedByName && match.submittedByEmail
                        ? ` (${match.submittedByEmail})`
                        : ""}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-fg-muted">Ward & Landmark</dt>
                  <dd className="mt-0.5 font-medium text-fg">
                    {match.ward}
                    {match.landmark ? ` · Near ${match.landmark}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Coordinates</dt>
                  <dd className="mt-0.5 font-mono text-fg">
                    {match.coordinates.lat.toFixed(5)}, {match.coordinates.lng.toFixed(5)}
                  </dd>
                </div>
                {match.submittedAt && (
                  <div>
                    <dt className="text-fg-muted">Submitted Time</dt>
                    <dd className="mt-0.5 font-medium text-fg">{match.submittedAt}</dd>
                  </div>
                )}
              </dl>

              {match.evidence.length > 0 && (
                <div className="border-t border-border-subtle pt-3">
                  <p className="mb-1.5 font-semibold text-fg">
                    Attached Evidence ({match.evidence.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {match.evidence.map((ev) => (
                      <span
                        key={ev.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-[11px] text-fg-secondary"
                      >
                        {ev.kind === "Photo" ? (
                          <FileImage className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                        )}
                        <span className="max-w-[180px] truncate font-medium text-fg">
                          {ev.fileName}
                        </span>
                        <span className="text-fg-muted">({ev.sizeLabel})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6">
              <StatusTimeline entries={match.timeline} />
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
              <h3 className="text-sm font-semibold text-fg">{t("track.snapshotTitle")}</h3>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-fg-muted">{t("dashboard.colCategory")}</dt>
                  <dd className="font-medium text-fg">{tCategory(match.category)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-muted">{t("track.locationLabel")}</dt>
                  <dd className="mt-0.5 flex items-start gap-1.5 text-fg-secondary">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info-text"
                      aria-hidden="true"
                    />
                    <span>
                      {match.location} ({match.ward})
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-muted">{t("complaints.departmentLabel")}</dt>
                  <dd className="text-fg-secondary">{match.department}</dd>
                </div>
              </dl>

              <div className="mt-4 space-y-2 border-t border-border-subtle pt-4">
                {isLocalSubmission ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full"
                      onClick={() => setDetailsOpen(true)}
                    >
                      {t("track.openFullDetails")}
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDeleteDialogOpen(true)}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-danger-ring bg-danger-soft px-4 text-sm font-semibold text-danger-text transition-colors hover:opacity-90"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Delete Complaint
                    </button>
                  </>
                ) : (
                  <Button href={`/complaints/${match.id}`} variant="secondary" className="w-full">
                    {t("track.openFullDetails")}
                  </Button>
                )}
              </div>
            </section>

            {match.incidentRef && (
              <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
                <div className="flex items-center gap-2 text-xs font-semibold text-info-text">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  {t("track.incidentLinkPrefix")} {match.incidentRef}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
                  {t("track.incidentLinkBody", { ids: match.relatedIds.join(", ") })}
                </p>
              </section>
            )}

            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                <ShieldCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
                {t("track.outcomeVerificationTitle")}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-fg-muted">{match.verificationNote}</p>
            </section>
          </aside>
        </div>
      )}

      {/* Full details dialog for newly submitted complaints stored locally */}
      <Dialog
        open={detailsOpen && Boolean(match)}
        onClose={() => setDetailsOpen(false)}
        title={match ? `${match.id} — Full Details` : "Complaint Details"}
        description={match ? `${tCategory(match.category)} · ${match.ward}` : undefined}
      >
        {match && (
          <div className="space-y-4 text-sm text-fg-secondary">
            <div>
              <h4 className="font-semibold text-fg">{match.title}</h4>
              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-fg-secondary">
                {match.description}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
              <div>
                <dt className="text-fg-muted">Status</dt>
                <dd className="mt-0.5 font-medium text-fg">{match.status}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">Priority</dt>
                <dd className="mt-0.5 font-medium text-fg">{tPriority(match.priority)}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">Department</dt>
                <dd className="mt-0.5 font-medium text-fg">{match.department}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">Submitted On</dt>
                <dd className="mt-0.5 font-medium text-fg">
                  {formatDate(match.submittedOn, locale)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-fg-muted">Location</dt>
                <dd className="mt-0.5 font-medium text-fg">
                  {match.location}
                  {match.landmark ? ` (Near ${match.landmark})` : ""} — {match.ward}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-fg-muted">Coordinates</dt>
                <dd className="mt-0.5 font-mono text-fg">
                  {match.coordinates.lat.toFixed(5)}, {match.coordinates.lng.toFixed(5)}
                </dd>
              </div>
            </dl>

            {match.evidence.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-fg">
                  Attached Evidence ({match.evidence.length})
                </p>
                <ul className="space-y-1.5">
                  {match.evidence.map((ev) => (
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

            <div className="flex justify-end pt-1">
              <Button type="button" variant="secondary" onClick={() => setDetailsOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Delete confirmation dialog for user-submitted complaints */}
      <Dialog
        open={deleteDialogOpen && Boolean(match) && isLocalSubmission}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete Complaint?"
        description="This will permanently remove your submitted complaint from this device."
      >
        {match && (
          <div className="space-y-4 text-sm text-fg-secondary">
            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
              <p className="font-mono font-semibold text-info-text">{match.id}</p>
              <p className="mt-1 font-semibold text-fg">{match.title}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button type="button" variant="secondary" onClick={() => setDeleteDialogOpen(false)}>
                Cancel
              </Button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-danger-solid px-4 text-sm font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
