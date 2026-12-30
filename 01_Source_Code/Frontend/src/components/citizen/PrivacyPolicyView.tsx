"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  EyeOff,
  FileCheck2,
  Globe2,
  Lock,
  PhoneCall,
  Printer,
  Scale,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { PRIVACY_CONTENT } from "@/i18n/privacyContent";
import { cn } from "@/lib/format";

const PILLAR_ICONS = [EyeOff, UserCheck, Lock, SlidersHorizontal] as const;
const AI_CARD_ICONS = [EyeOff, Shield, FileCheck2, Globe2] as const;

export default function PrivacyPolicyView() {
  const { locale } = useI18n();
  const content = PRIVACY_CONTENT[locale] ?? PRIVACY_CONTENT.en;

  const sectionsMeta = [
    {
      id: "data-collection",
      number: "01",
      shortLabel: content.sections.dataCollection.shortLabel,
      Icon: Database,
    },
    {
      id: "ai-ethics",
      number: "02",
      shortLabel: content.sections.aiEthics.shortLabel,
      Icon: Bot,
    },
    {
      id: "security-controls",
      number: "03",
      shortLabel: content.sections.securityControls.shortLabel,
      Icon: Lock,
    },
    {
      id: "citizen-rights",
      number: "04",
      shortLabel: content.sections.citizenRights.shortLabel,
      Icon: UserCheck,
    },
    {
      id: "emergency-protocol",
      number: "05",
      shortLabel: content.sections.emergencyProtocol.shortLabel,
      Icon: ShieldAlert,
    },
    {
      id: "retention-never",
      number: "06",
      shortLabel: content.sections.retentionNever.shortLabel,
      Icon: EyeOff,
    },
    {
      id: "governance-roadmap",
      number: "07",
      shortLabel: content.sections.governanceRoadmap.shortLabel,
      Icon: Scale,
    },
  ] as const;

  const [activeId, setActiveId] = useState<string>(sectionsMeta[0].id);

  const jumpToSection = (id: string): void => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Trust Hero Card */}
      <section className="relative overflow-hidden rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-ring bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-text">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {content.badges.dpdp}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-info-ring bg-info-soft px-3 py-1 text-xs font-semibold text-info-text">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {content.badges.responsibleAi}
              </span>
              <span className="rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-fg-muted">
                {content.badges.version}
              </span>
            </div>

            <h2 className="mt-3.5 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {content.heroTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-fg-secondary sm:text-base">
              {content.heroLeadPrefix}
              <strong className="text-fg">{content.heroLeadStrong}</strong>
              {content.heroLeadSuffix}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface-elevated px-4 text-xs font-semibold text-fg transition-colors hover:border-border-strong hover:bg-surface-subtle"
            >
              <Printer className="h-4 w-4 text-fg-secondary" aria-hidden="true" />
              {content.printBtn}
            </button>
            <Link
              href="/settings"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {content.managePermissionsBtn}
            </Link>
          </div>
        </div>

        {/* 4 Core Trust Pillars */}
        <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {content.pillars.map((pillar, idx) => {
            const Icon = PILLAR_ICONS[idx] ?? Shield;
            return (
              <div
                key={pillar.title}
                className="flex flex-col rounded-xl border border-border-subtle bg-surface-elevated/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text ring-1 ring-accent-ring">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="rounded-md bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-fg-muted ring-1 ring-border-subtle">
                    {pillar.badge}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-fg">{pillar.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-fg-secondary">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mobile / Tablet Quick-Jump Pills */}
      <nav
        aria-label={content.tocTitle}
        className="flex gap-2 overflow-x-auto pb-1 lg:hidden print:hidden"
      >
        {sectionsMeta.map(({ id, number, shortLabel }) => {
          const active = activeId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => jumpToSection(id)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "border-brand-600 bg-accent-soft text-accent-text"
                  : "border-border-subtle bg-surface text-fg-secondary hover:border-border-strong hover:text-fg",
              )}
            >
              <span className="mr-1 font-mono opacity-75">{number}</span>
              {shortLabel}
            </button>
          );
        })}
      </nav>

      {/* Main Responsive 12-Col Layout: Sticky Desktop TOC + Policy Chapters */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="hidden lg:col-span-4 lg:block xl:col-span-3 print:hidden">
          <nav
            aria-label={content.tocTitle}
            className="sticky top-24 space-y-1 rounded-2xl border border-border-subtle bg-surface p-3 shadow-card"
          >
            <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              {content.tocTitle}
            </p>
            {sectionsMeta.map(({ id, number, shortLabel, Icon }) => {
              const active = activeId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => jumpToSection(id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors",
                    active
                      ? "bg-accent-soft font-semibold text-accent-text"
                      : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1 truncate">{shortLabel}</span>
                  <span className="font-mono text-[10px] opacity-70">{number}</span>
                </button>
              );
            })}

            <div className="mt-3 border-t border-border-subtle pt-3">
              <div className="rounded-xl border border-danger-ring/60 bg-danger-soft/70 p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-danger-text">
                  <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {content.emergencyBoxTitle}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-danger-text/90">
                  {content.emergencyBoxDesc}
                </p>
              </div>
            </div>
          </nav>
        </aside>

        <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
          {/* SECTION 01: Data Collection */}
          <section
            id="data-collection"
            className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent-text">
                01
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.dataCollection.title}
                </h3>
                <p className="text-xs text-fg-muted">{content.sections.dataCollection.subtitle}</p>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="mt-4 hidden overflow-x-auto rounded-xl border border-border-subtle md:block">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-surface-elevated text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
                  <tr>
                    <th className="px-4 py-3">{content.sections.dataCollection.colCategory}</th>
                    <th className="px-4 py-3">{content.sections.dataCollection.colFields}</th>
                    <th className="px-4 py-3">{content.sections.dataCollection.colPurpose}</th>
                    <th className="px-4 py-3">{content.sections.dataCollection.colStorage}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {content.sections.dataCollection.rows.map((row) => (
                    <tr key={row.category} className="align-top hover:bg-surface-elevated/40">
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-fg">
                        {row.category}
                      </td>
                      <td className="px-4 py-3 text-fg-secondary">{row.fields}</td>
                      <td className="px-4 py-3 text-fg-secondary">{row.purpose}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-info-text">
                        {row.storage}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <ul className="mt-4 space-y-3 md:hidden">
              {content.sections.dataCollection.rows.map((row) => (
                <li
                  key={row.category}
                  className="rounded-xl border border-border-subtle bg-surface-elevated/50 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-fg">{row.category}</p>
                    <span className="rounded bg-surface px-2 py-0.5 font-mono text-[10px] text-info-text ring-1 ring-border-subtle">
                      {row.storage}
                    </span>
                  </div>
                  <p className="mt-1.5 text-fg-secondary">
                    <strong className="text-fg">
                      {content.sections.dataCollection.mobileFieldsLabel}
                    </strong>{" "}
                    {row.fields}
                  </p>
                  <p className="mt-1 text-fg-secondary">
                    <strong className="text-fg">
                      {content.sections.dataCollection.mobileWhyLabel}
                    </strong>{" "}
                    {row.purpose}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          {/* SECTION 02: AI Transparency, PII Redaction & RAG Ethics */}
          <section
            id="ai-ethics"
            className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent-text">
                02
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.aiEthics.title}
                </h3>
                <p className="text-xs text-fg-muted">{content.sections.aiEthics.subtitle}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {content.sections.aiEthics.cards.map((card, idx) => {
                const Icon = AI_CARD_ICONS[idx] ?? Shield;
                return (
                  <div
                    key={card.title}
                    className="rounded-xl border border-border-subtle bg-surface-elevated/50 p-4"
                  >
                    <p className="flex items-center gap-2 text-sm font-semibold text-fg">
                      <Icon className="h-4 w-4 text-accent-text" aria-hidden="true" />
                      {card.title}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-fg-secondary">{card.body}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 03: Security Controls */}
          <section
            id="security-controls"
            className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent-text">
                03
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.securityControls.title}
                </h3>
                <p className="text-xs text-fg-muted">
                  {content.sections.securityControls.subtitle}
                </p>
              </div>
            </div>

            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {content.sections.securityControls.items.map((item) => (
                <li
                  key={item.title}
                  className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-elevated/45 p-3.5"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-fg-secondary">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* SECTION 04: Citizen Rights */}
          <section
            id="citizen-rights"
            className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent-text">
                04
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.citizenRights.title}
                </h3>
                <p className="text-xs text-fg-muted">{content.sections.citizenRights.subtitle}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {content.sections.citizenRights.cards.map((card) => (
                <div key={card.title} className="rounded-xl border border-border-subtle p-4">
                  <p className="text-sm font-semibold text-fg">{card.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-fg-secondary">
                    {card.body}
                    {card.linkText && (
                      <>
                        {" "}
                        <Link
                          href="/settings"
                          className="font-semibold text-accent-text hover:underline"
                        >
                          {card.linkText}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* SECTION 05: Emergency & Sensitive Protocol */}
          <section
            id="emergency-protocol"
            className="scroll-mt-24 rounded-2xl border border-danger-ring/60 bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-danger-soft font-mono text-xs font-bold text-danger-text">
                05
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.emergencyProtocol.title}
                </h3>
                <p className="text-xs text-fg-muted">
                  {content.sections.emergencyProtocol.subtitle}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-fg-secondary sm:text-sm">
              <div className="flex items-start gap-3 rounded-xl border border-danger-ring bg-danger-soft p-4 text-danger-text">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">{content.sections.emergencyProtocol.alertTitle}</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {content.sections.emergencyProtocol.alertBody}
                  </p>
                </div>
              </div>

              <p>{content.sections.emergencyProtocol.sensitiveNote}</p>
            </div>
          </section>

          {/* SECTION 06: What We Never Do */}
          <section
            id="retention-never"
            className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent-text">
                06
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.retentionNever.title}
                </h3>
                <p className="text-xs text-fg-muted">
                  {content.sections.retentionNever.subtitle}
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5">
              {content.sections.retentionNever.rules.map((rule) => (
                <li
                  key={rule}
                  className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-elevated/40 px-3.5 py-2.5 text-xs text-fg-secondary sm:text-sm"
                >
                  <XCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-danger-text"
                    aria-hidden="true"
                  />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* SECTION 07: Hackathon Governance & Production Roadmap */}
          <section
            id="governance-roadmap"
            className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-info-soft font-mono text-xs font-bold text-info-text">
                07
              </span>
              <div>
                <h3 className="text-base font-bold text-fg sm:text-lg">
                  {content.sections.governanceRoadmap.title}
                </h3>
                <p className="text-xs text-fg-muted">
                  {content.sections.governanceRoadmap.subtitle}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-accent-ring/60 bg-accent-soft/35 p-4">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-text">
                  <Server className="h-4 w-4" aria-hidden="true" />
                  {content.sections.governanceRoadmap.liveHeading}
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs text-fg-secondary">
                  {content.sections.governanceRoadmap.livePoints.map((pt) => (
                    <li key={pt}>• {pt}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-border-subtle bg-surface-elevated/60 p-4">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-info-text">
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  {content.sections.governanceRoadmap.roadmapHeading}
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs text-fg-secondary">
                  {content.sections.governanceRoadmap.roadmapPoints.map((pt) => (
                    <li key={pt}>• {pt}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4 print:hidden">
              <p className="text-xs text-fg-muted">
                {content.sections.governanceRoadmap.footerPrompt}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/settings"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated px-3.5 text-xs font-semibold text-fg transition-colors hover:border-border-strong"
                >
                  {content.sections.governanceRoadmap.openSettingsBtn}
                </Link>
                <Link
                  href="/complaints/new"
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-brand-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  {content.sections.governanceRoadmap.submitComplaintBtn}
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
