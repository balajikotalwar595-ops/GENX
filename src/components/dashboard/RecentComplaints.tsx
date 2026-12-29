import { ArrowRight, Calendar, Eye } from "lucide-react";
import StatusBadge from "./StatusBadge";
import Button from "@/components/ui/Button";
import { formatDate } from "@/lib/format";
import type { Complaint } from "@/types/dashboard";

interface RecentComplaintsProps {
  complaints: Complaint[];
}

function ViewDetailsLink({ complaint, compact = false }: { complaint: Complaint; compact?: boolean }) {
  return (
    <Button
      href="#"
      variant="secondary"
      size="sm"
      ariaLabel={`View details of complaint ${complaint.id}`}
      className={compact ? "w-full" : undefined}
    >
      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
      View Details
    </Button>
  );
}

export default function RecentComplaints({ complaints }: RecentComplaintsProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card" aria-labelledby="recent-complaints-heading">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h2 id="recent-complaints-heading" className="text-base font-semibold text-slate-900">
            Recent Complaints
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">Your latest submitted grievances and their status.</p>
        </div>
        <Button href="#" variant="ghost" size="sm">
          View all
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      {/* Table – tablet and up */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[640px] text-left text-sm xl:min-w-[760px]">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-5 py-3">Complaint ID</th>
              <th scope="col" className="px-5 py-3">Complaint Title</th>
              <th scope="col" className="hidden px-5 py-3 xl:table-cell">Category</th>
              <th scope="col" className="px-5 py-3">Submitted</th>
              <th scope="col" className="px-5 py-3">Status</th>
              <th scope="col" className="px-5 py-3 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {complaints.map((complaint) => (
              <tr key={complaint.id} className="transition-colors hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-brand-700">{complaint.id}</td>
                <td className="max-w-[280px] px-5 py-4">
                  <p className="truncate font-medium text-slate-800" title={complaint.title}>
                    {complaint.title}
                  </p>
                  {/* Category shown inline when its column is hidden */}
                  <p className="mt-0.5 truncate text-xs text-slate-500 xl:hidden">{complaint.category}</p>
                </td>
                <td className="hidden whitespace-nowrap px-5 py-4 text-slate-600 xl:table-cell">{complaint.category}</td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                  <time dateTime={complaint.submittedOn}>{formatDate(complaint.submittedOn)}</time>
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={complaint.status} />
                </td>
                <td className="px-5 py-4 text-right">
                  <ViewDetailsLink complaint={complaint} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Card list – mobile */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {complaints.map((complaint) => (
          <li key={complaint.id} className="space-y-3 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <span className="font-mono text-xs font-semibold text-brand-700">{complaint.id}</span>
              <StatusBadge status={complaint.status} />
            </div>
            <div>
              <p className="font-medium leading-snug text-slate-800">{complaint.title}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>{complaint.category}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <time dateTime={complaint.submittedOn}>{formatDate(complaint.submittedOn)}</time>
                </span>
              </div>
            </div>
            <ViewDetailsLink complaint={complaint} compact />
          </li>
        ))}
      </ul>
    </section>
  );
}
