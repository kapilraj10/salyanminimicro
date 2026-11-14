import { cn } from "@/lib/utils";

export const inputClass =
  "h-10 w-full rounded-lg border border-stroke bg-white px-3 text-sm text-ink-1 shadow-[0_1px_2px_rgba(15,29,34,0.03)] outline-none transition-colors placeholder:text-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:bg-canvas disabled:text-ink-3 aria-[invalid=true]:border-red-500 aria-[invalid=true]:ring-red-500/15";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  optional?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-ink-2">
        {label}
        {optional && <span className="ml-1 font-normal text-ink-3">({optional})</span>}
      </label>
      {children}
      {error ? (
        <p className="m-0 text-xs font-medium text-red-600">{error}</p>
      ) : (
        hint && <p className="m-0 text-xs text-ink-3">{hint}</p>
      )}
    </div>
  );
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select className={cn(inputClass, "cursor-pointer pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "h-auto min-h-24 py-2 leading-relaxed", className)} {...props} />;
}

export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  id: string;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink-2">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-5 w-9 cursor-pointer rounded-full transition-colors focus-visible:ring-3 focus-visible:ring-brand/25 focus-visible:outline-none",
          checked ? "bg-brand" : "bg-slate-300",
        )}
      >
        <span className={cn("absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform", checked && "translate-x-4")} />
      </button>
      {label}
    </label>
  );
}

/** Two-column responsive form grid. */
export function FormGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid gap-4 sm:grid-cols-2", className)}>{children}</div>;
}
