import { cn } from "@/lib/utils";

/** Horizontally scrollable table that keeps its column layout on small screens. */
export function DataTable({ children, minWidth = 760, className }: { children: React.ReactNode; minWidth?: number; className?: string }) {
  return (
    <div className={cn("relative w-full max-w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-left text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-y border-stroke bg-canvas/70 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
      <tr>{children}</tr>
    </thead>
  );
}

export function Th({ children, className, align }: { children?: React.ReactNode; className?: string; align?: "right" }) {
  return <th className={cn("px-4 py-2.5 font-semibold whitespace-nowrap first:pl-5 last:pr-5", align === "right" && "text-right", className)}>{children}</th>;
}

export function TBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-stroke-soft">{children}</tbody>;
}

export function Tr({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <tr onClick={onClick} className={cn("transition-colors hover:bg-canvas/60", onClick && "cursor-pointer", className)}>
      {children}
    </tr>
  );
}

export function Td({ children, className, align }: { children?: React.ReactNode; className?: string; align?: "right" }) {
  return <td className={cn("px-4 py-3 align-middle text-ink-2 first:pl-5 last:pr-5", align === "right" && "text-right", className)}>{children}</td>;
}
