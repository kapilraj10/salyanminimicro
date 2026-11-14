"use client";

import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "./form";

/** Row of filter controls above a table. */
export function FilterBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-end gap-2.5 border-b border-stroke px-5 py-3.5", className)}>{children}</div>;
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
  label: string;
}) {
  return (
    <div className={cn("relative min-w-[220px] flex-1", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(inputClass, "pr-8 pl-9")}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-ink-3 hover:text-ink-1"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** Compact labelled control for filter bars. */
export function FilterControl({ label, htmlFor, children, className }: { label: string; htmlFor: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Segmented tabs (e.g. Upcoming / Past). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-lg border border-stroke bg-canvas p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 cursor-pointer rounded-md px-3 text-[13px] font-semibold transition-colors",
            value === o.value ? "bg-white text-ink-1 shadow-[0_1px_2px_rgba(15,29,34,0.08)]" : "text-ink-3 hover:text-ink-1",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Debounced value for search inputs. */
export { useDebounced } from "./use-debounced";
