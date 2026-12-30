import { PageLoadingSkeleton } from "@/components/ui/LoadingSkeleton";

export default function AppLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageLoadingSkeleton />
    </div>
  );
}
