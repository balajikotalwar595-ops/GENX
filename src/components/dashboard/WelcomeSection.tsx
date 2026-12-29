import { Plus, ShieldCheck } from "lucide-react";
import Button from "@/components/ui/Button";

export default function WelcomeSection() {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-brand-100 bg-white p-5 shadow-card sm:p-7">
      {/* Subtle decorative accent */}
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-50"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 right-24 hidden h-48 w-48 rounded-full bg-sky-50 sm:block"
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Citizen Account
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Welcome back, Citizen!</h2>
          <p className="mt-1.5 text-sm text-slate-600 sm:text-base">
            Stay informed and take action on your community issues.
          </p>
        </div>

        <Button href="#" size="lg" className="w-full sm:w-auto">
          <Plus className="h-5 w-5" aria-hidden="true" />
          Submit a Complaint
        </Button>
      </div>
    </section>
  );
}
