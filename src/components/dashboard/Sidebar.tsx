"use client";

import {
  Bell,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Settings,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { cn } from "@/lib/format";
import type { NavItem, NavKey } from "@/types/dashboard";

const NAV_ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  complaints: FileText,
  track: MapPinned,
  notifications: Bell,
  profile: UserRound,
  settings: Settings,
};

interface SidebarProps {
  items: NavItem[];
  activeKey: NavKey;
  open: boolean;
  onClose: () => void;
  onNavigate: (key: NavKey) => void;
}

export default function Sidebar({ items, activeKey, open, onClose, onNavigate }: SidebarProps) {
  return (
    <>
      {/* Mobile / tablet overlay */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        id="dashboard-sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:w-64 lg:translate-x-0",
          open ? "translate-x-0 shadow-xl" : "-translate-x-full",
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <BrandLogo />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-brand-500 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Menu</p>
          <ul className="space-y-1">
            {items.map((item) => {
              const Icon = NAV_ICONS[item.key];
              const active = item.key === activeKey;
              return (
                <li key={item.key}>
                  <a
                    href={item.href}
                    onClick={(event) => {
                      event.preventDefault();
                      onNavigate(item.key);
                    }}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-500",
                      active
                        ? "bg-brand-50 text-brand-700"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                    )}
                  >
                    {active && (
                      <span className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-600" aria-hidden="true" />
                    )}
                    <Icon
                      className={cn(
                        "h-5 w-5 shrink-0",
                        active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600",
                      )}
                      aria-hidden="true"
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          active ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600",
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="space-y-3 border-t border-slate-100 p-3">
          <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-slate-600">
              Your grievances are handled securely and routed to the right department.
            </p>
          </div>
          <a
            href="#"
            onClick={(event) => event.preventDefault()}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            Logout
          </a>
        </div>
      </aside>
    </>
  );
}
