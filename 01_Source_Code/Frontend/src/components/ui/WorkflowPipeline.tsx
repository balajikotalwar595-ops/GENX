"use client";

import {
  Building2,
  CheckCircle2,
  FilePlus2,
  GitBranch,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";

interface WorkflowStage {
  number: number;
  titleKey: string;
  descKey: string;
  Icon: LucideIcon;
  iconStyle: string;
}

const STAGES: readonly WorkflowStage[] = [
  {
    number: 1,
    titleKey: "workflow.stage1Title",
    descKey: "workflow.stage1Desc",
    Icon: FilePlus2,
    iconStyle: "bg-accent-soft text-accent-text ring-accent-ring",
  },
  {
    number: 2,
    titleKey: "workflow.stage2Title",
    descKey: "workflow.stage2Desc",
    Icon: GitBranch,
    iconStyle: "bg-info-soft text-info-text ring-info-ring",
  },
  {
    number: 3,
    titleKey: "workflow.stage3Title",
    descKey: "workflow.stage3Desc",
    Icon: Layers,
    iconStyle: "bg-warning-soft text-warning-text ring-warning-ring",
  },
  {
    number: 4,
    titleKey: "workflow.stage4Title",
    descKey: "workflow.stage4Desc",
    Icon: Building2,
    iconStyle: "bg-info-soft text-info-text ring-info-ring",
  },
  {
    number: 5,
    titleKey: "workflow.stage5Title",
    descKey: "workflow.stage5Desc",
    Icon: CheckCircle2,
    iconStyle: "bg-accent-soft text-accent-text ring-accent-ring",
  },
] as const;

interface WorkflowPipelineProps {
  compact?: boolean;
  className?: string;
}

export default function WorkflowPipeline({ compact = false, className }: WorkflowPipelineProps) {
  const { t } = useI18n();

  return (
    <section
      className={cn(
        "rounded-2xl border border-border-subtle bg-surface p-5 shadow-card",
        className,
      )}
      aria-labelledby="workflow-pipeline-heading"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-text">
            {t("workflow.eyebrow")}
          </p>
          <h2 id="workflow-pipeline-heading" className="mt-0.5 text-base font-semibold text-fg">
            {t("workflow.title")}
          </h2>
        </div>
        <span className="inline-flex w-fit items-center rounded-full border border-info-ring bg-info-soft px-2.5 py-0.5 text-[11px] font-medium text-info-text">
          {t("workflow.badge")}
        </span>
      </div>

      <ol
        className={cn(
          "mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5",
          compact && "mt-3 gap-2.5",
        )}
      >
        {STAGES.map(({ number, titleKey, descKey, Icon, iconStyle }) => (
          <li
            key={number}
            className="flex flex-col rounded-xl border border-border-subtle bg-surface-elevated/60 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1",
                  iconStyle,
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-mono text-[11px] font-semibold text-fg-muted">0{number}</span>
            </div>
            <p className="mt-3 text-sm font-semibold text-fg">{t(titleKey)}</p>
            {!compact && (
              <p className="mt-1 text-xs leading-relaxed text-fg-muted">{t(descKey)}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
