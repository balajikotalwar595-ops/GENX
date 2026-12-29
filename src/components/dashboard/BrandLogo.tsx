import { Landmark } from "lucide-react";

interface BrandLogoProps {
  subtitle?: boolean;
}

export default function BrandLogo({ subtitle = true }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-600/30">
        <Landmark className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="leading-tight">
        <p className="text-lg font-bold tracking-tight text-slate-900">
          NEXT<span className="text-brand-600">CIV</span>
        </p>
        {subtitle && <p className="text-[11px] font-medium text-slate-500">Citizen Services Portal</p>}
      </div>
    </div>
  );
}
