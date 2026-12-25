import { Ban, CheckCircle2, CircleDashed, CircleDot, Clock3, RotateCcw, TriangleAlert, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";

const tones: Record<Tone, string> = {
  success: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  warning: "bg-amber-50 text-amber-800 ring-amber-600/20",
  danger: "bg-red-50 text-red-700 ring-red-600/15",
  info: "bg-sky-50 text-sky-700 ring-sky-600/15",
  neutral: "bg-slate-100 text-slate-600 ring-slate-500/15",
  brand: "bg-brand-soft text-brand ring-brand/15",
};

export function Badge({ tone = "neutral", icon, children, className }: { tone?: Tone; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset [&_svg]:size-3", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

/** Status → tone + icon, so state is never conveyed by color alone. */
const STATUS: Record<string, { tone: Tone; Icon: React.ComponentType }> = {
  CONFIRMED: { tone: "success", Icon: CheckCircle2 },
  COMPLETED: { tone: "info", Icon: CheckCircle2 },
  PENDING: { tone: "warning", Icon: Clock3 },
  CANCELLED: { tone: "danger", Icon: Ban },
  SCHEDULED: { tone: "brand", Icon: Clock3 },
  DEPARTED: { tone: "info", Icon: CircleDot },
  PAID: { tone: "success", Icon: Wallet },
  UNPAID: { tone: "warning", Icon: CircleDashed },
  WAITING: { tone: "warning", Icon: Clock3 },
  PROCESSING: { tone: "warning", Icon: Clock3 },
  REVIEW: { tone: "danger", Icon: TriangleAlert },
  FAILED: { tone: "danger", Icon: Ban },
  CANCELED: { tone: "danger", Icon: Ban },
  EXPIRED: { tone: "neutral", Icon: Clock3 },
  REFUNDED: { tone: "neutral", Icon: RotateCcw },
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  const s = STATUS[status] ?? { tone: "neutral" as Tone, Icon: CircleDot };
  return (
    <Badge tone={s.tone} icon={<s.Icon />}>
      {label}
    </Badge>
  );
}

export function ActiveBadge({ active, labels }: { active: boolean; labels: { active: string; inactive: string } }) {
  return (
    <Badge tone={active ? "success" : "neutral"} icon={<span className={cn("size-1.5 rounded-full", active ? "bg-emerald-500" : "bg-slate-400")} />}>
      {active ? labels.active : labels.inactive}
    </Badge>
  );
}
