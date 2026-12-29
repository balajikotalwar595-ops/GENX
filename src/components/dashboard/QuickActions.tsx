import { Bell, ChevronRight, CirclePlus, MapPinned, Phone, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import type { QuickAction, QuickActionKey } from "@/types/dashboard";

const ACTION_STYLES: Record<QuickActionKey, { Icon: LucideIcon; icon: string }> = {
  submit: { Icon: CirclePlus, icon: "bg-brand-600 text-white" },
  track: { Icon: MapPinned, icon: "bg-sky-50 text-sky-600 ring-1 ring-sky-100" },
  notifications: { Icon: Bell, icon: "bg-amber-50 text-amber-600 ring-1 ring-amber-100" },
};

interface QuickActionsProps {
  actions: QuickAction[];
}

export default function QuickActions({ actions }: QuickActionsProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card" aria-labelledby="quick-actions-heading">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 id="quick-actions-heading" className="text-base font-semibold text-slate-900">
            Quick Actions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">Common tasks, one click away.</p>
        </div>
        <ul className="grid grid-cols-1 gap-2 p-3 md:grid-cols-3 2xl:grid-cols-1">
          {actions.map((action) => {
            const { Icon, icon } = ACTION_STYLES[action.key];
            return (
              <li key={action.key}>
                <a
                  href={action.href}
                  className="group flex h-full items-center gap-4 rounded-xl border border-transparent p-3 transition-colors hover:border-slate-200 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-500"
                >
                  <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", icon)}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-800">{action.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{action.description}</span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500"
                    aria-hidden="true"
                  />
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <aside className="rounded-2xl border border-brand-100 bg-brand-50/60 p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-brand-100">
            <Phone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-800">Need urgent help?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              For emergencies, call the civic helpline <span className="font-semibold text-brand-700">1800-123-4567</span>{" "}
              (24×7, toll-free).
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
