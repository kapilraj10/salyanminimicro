import { cn } from "@/lib/utils";

export const fieldClass =
  "h-12 w-full rounded-xl border border-field bg-white px-3.5 text-base text-ink focus:border-primary focus:outline-2 focus:outline-primary/30 aria-[invalid=true]:border-destructive";

export const primaryButton =
  "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-bold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60";

export const ctaButton =
  "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-cta px-5 text-base font-bold text-white no-underline hover:bg-cta-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-60";

export const bookingButton =
  "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f28c28] px-5 text-base font-bold text-[#12254a] no-underline hover:bg-[#e67b16] disabled:cursor-not-allowed disabled:opacity-60";

export function Field({
  label,
  htmlFor,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-base font-semibold text-subtle">
        {label}
      </label>
      {children}
      {error && <p className="m-0 text-base font-semibold text-destructive">{error}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="m-0 rounded-xl border border-help-line bg-help px-4 py-3 text-base font-semibold text-destructive">
      {message}
    </p>
  );
}

export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-line bg-white p-5 sm:p-6", className)}>{children}</div>;
}
