import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "./card";

export function StatCard({
  label,
  value,
  icon: Icon,
  change,
  changeLabel,
  hint,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Percent change; null/undefined hides the indicator (no historical baseline). */
  change?: number | null;
  changeLabel?: string;
  hint?: string;
}) {
  const hasChange = change !== null && change !== undefined;
  const up = hasChange && change > 0;
  const down = hasChange && change < 0;
  const Trend = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-[13px] font-medium text-ink-3">{label}</p>
        <span className="flex size-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="m-0 text-2xl font-bold tracking-tight text-ink-1 tabular-nums">{value}</p>
      <div className="flex min-h-5 flex-wrap items-center gap-1.5 text-xs text-ink-3">
        {hasChange && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold",
              up && "bg-emerald-50 text-emerald-700",
              down && "bg-red-50 text-red-700",
              !up && !down && "bg-slate-100 text-slate-600",
            )}
          >
            <Trend className="size-3.5" aria-hidden="true" />
            {Math.abs(change)}%
          </span>
        )}
        {hasChange && changeLabel && <span>{changeLabel}</span>}
        {!hasChange && hint && <span>{hint}</span>}
      </div>
    </Card>
  );
}
