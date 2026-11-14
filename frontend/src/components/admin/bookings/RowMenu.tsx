"use client";

import { MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type RowAction = { label: string; icon: React.ComponentType<{ className?: string }>; onClick: () => void; danger?: boolean; hidden?: boolean };

/** "⋯" actions menu for table rows. Danger actions are separated at the bottom. */
export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  const visible = actions.filter((a) => !a.hidden);
  const normal = visible.filter((a) => !a.danger);
  const danger = visible.filter((a) => a.danger);
  const item = (a: RowAction) => (
    <DropdownMenuItem key={a.label} onClick={a.onClick} className={cn("gap-2", a.danger && "text-red-600")}>
      <a.icon className="size-4" /> {a.label}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-ink-3 hover:bg-canvas hover:text-ink-1"
        onClick={(e) => e.stopPropagation()}
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {normal.map(item)}
        {danger.length > 0 && normal.length > 0 && <DropdownMenuSeparator />}
        {danger.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
