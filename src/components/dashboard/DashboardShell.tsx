"use client";

import { useEffect, useState, type ReactNode } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { navItems } from "@/data/dashboard";
import type { Citizen, NavKey } from "@/types/dashboard";

interface DashboardShellProps {
  citizen: Citizen;
  children: ReactNode;
}

export default function DashboardShell({ citizen, children }: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [activeKey, setActiveKey] = useState<NavKey>("dashboard");

  // Close the mobile drawer with Escape and lock body scroll while it is open.
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [sidebarOpen]);

  const handleNavigate = (key: NavKey): void => {
    setActiveKey(key);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar
        items={navItems}
        activeKey={activeKey}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNavigate={handleNavigate}
      />

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        <Topbar citizen={citizen} onMenuClick={() => setSidebarOpen(true)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        <footer className="border-t border-slate-200 bg-white/60 px-4 py-4 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
          © 2026 NEXTCIV · Citizen Grievance Redressal Platform · HackFusion 4
        </footer>
      </div>
    </div>
  );
}
