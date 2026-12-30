"use client";

import { Search, X } from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
}: SearchInputProps) {
  const { t } = useI18n();

  return (
    <div className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-10 w-full rounded-lg border border-border-subtle bg-surface pl-9 pr-9 text-sm text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/20"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-fg-muted hover:bg-surface-elevated hover:text-fg"
          aria-label={t("common.clearSearch")}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

interface SelectFilterOption {
  value: string;
  label: string;
}

interface SelectFilterProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectFilterOption[];
  className?: string;
}

export function SelectFilter({ id, label, value, onChange, options, className }: SelectFilterProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-lg border border-border-subtle bg-surface px-3 text-sm text-fg transition-colors hover:border-border-strong focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/20"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
