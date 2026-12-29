"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, LogOut, Menu, Search, Settings, UserRound } from "lucide-react";
import { cn } from "@/lib/format";
import type { Citizen } from "@/types/dashboard";

interface TopbarProps {
  citizen: Citizen;
  onMenuClick: () => void;
}

function SearchField({ className }: { className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        placeholder="Search complaints, IDs, categories..."
        aria-label="Search"
        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100"
      />
    </div>
  );
}

export default function Topbar({ citizen, onMenuClick }: TopbarProps) {
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuClick}
          className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-500 lg:hidden"
          aria-label="Open navigation"
          aria-controls="dashboard-sidebar"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">Citizen Dashboard</h1>

        <SearchField className="ml-auto hidden w-full max-w-xs md:block lg:max-w-sm" />

        <div className="ml-auto flex items-center gap-1 sm:gap-2 md:ml-2">
          <button
            type="button"
            className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-500"
            aria-label={`Notifications (${citizen.unreadNotifications} unread)`}
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {citizen.unreadNotifications > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
                {citizen.unreadNotifications}
              </span>
            )}
          </button>

          <span className="mx-1 hidden h-8 w-px bg-slate-200 sm:block" aria-hidden="true" />

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="flex items-center gap-2 rounded-lg p-1 pr-1.5 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-500 sm:pr-2"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 ring-2 ring-white">
                {citizen.initials}
              </span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-semibold text-slate-800">{citizen.name}</span>
                <span className="block text-xs text-slate-500">{citizen.citizenId}</span>
              </span>
              <ChevronDown
                className={cn("h-4 w-4 text-slate-400 transition-transform", menuOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
              >
                <div className="border-b border-slate-100 px-4 py-3 sm:hidden">
                  <p className="text-sm font-semibold text-slate-800">{citizen.name}</p>
                  <p className="text-xs text-slate-500">{citizen.citizenId}</p>
                </div>
                {[
                  { label: "My Profile", Icon: UserRound },
                  { label: "Settings", Icon: Settings },
                ].map(({ label, Icon }) => (
                  <button
                    key={label}
                    type="button"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    {label}
                  </button>
                ))}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Search on small screens */}
      <div className="px-4 pb-3 sm:px-6 md:hidden">
        <SearchField />
      </div>
    </header>
  );
}
