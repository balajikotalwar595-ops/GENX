"use client";

import type { ReactNode } from "react";
import Button from "./Button";
import { useI18n } from "@/i18n/provider";

interface LocalizedLinkButtonProps {
  href: string;
  labelKey: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
}

export default function LocalizedLinkButton({
  href,
  labelKey,
  variant = "primary",
  size = "md",
  icon,
}: LocalizedLinkButtonProps) {
  const { t } = useI18n();
  return (
    <Button href={href} variant={variant} size={size}>
      {icon}
      {t(labelKey)}
    </Button>
  );
}
