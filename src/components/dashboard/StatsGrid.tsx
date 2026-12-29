import StatCard from "./StatCard";
import type { StatItem } from "@/types/dashboard";

interface StatsGridProps {
  stats: StatItem[];
}

export default function StatsGrid({ stats }: StatsGridProps) {
  const total = stats.find((stat) => stat.key === "total")?.value ?? 0;

  return (
    <section aria-label="Complaint statistics">
      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4 lg:gap-6">
        {stats.map((stat) => (
          <StatCard
            key={stat.key}
            stat={stat}
            percent={total > 0 ? Math.round((stat.value / total) * 100) : 0}
          />
        ))}
      </div>
    </section>
  );
}
