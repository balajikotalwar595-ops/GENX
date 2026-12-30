import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/format";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface BaseButtonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  ariaLabel?: string;
}

interface LinkButtonProps extends BaseButtonProps {
  href: string;
  type?: never;
  onClick?: never;
  disabled?: never;
}

interface ActionButtonProps
  extends BaseButtonProps,
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "aria-label"> {
  href?: undefined;
}

export type ButtonProps = LinkButtonProps | ActionButtonProps;

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-600/50",
  secondary:
    "border border-border-subtle bg-surface text-fg hover:border-border-strong hover:bg-surface-elevated disabled:opacity-50",
  ghost: "text-info-text hover:bg-info-soft disabled:opacity-50",
  danger:
    "border border-danger-ring bg-danger-soft text-danger-text hover:opacity-90 disabled:opacity-50",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 px-3 text-xs",
  md: "h-10 gap-2 px-4 text-sm",
  lg: "h-11 gap-2 px-5 text-sm",
};

const BASE_CLASSES =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed";

/** Reusable link or button aligned with NEXTCIV semantic tokens. */
export default function Button(props: ButtonProps) {
  const { children, variant = "primary", size = "md", className, ariaLabel } = props;
  const classes = cn(BASE_CLASSES, VARIANTS[variant], SIZES[size], className);

  if (typeof props.href === "string") {
    return (
      <Link href={props.href} aria-label={ariaLabel} className={classes}>
        {children}
      </Link>
    );
  }

  const { href: _href, variant: _v, size: _s, className: _c, ariaLabel: _a, type = "button", ...rest } = props;
  return (
    <button type={type} aria-label={ariaLabel} className={classes} {...rest}>
      {children}
    </button>
  );
}
