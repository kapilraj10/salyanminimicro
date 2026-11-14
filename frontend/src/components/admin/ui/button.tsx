import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
type Size = "sm" | "md";

const base =
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap no-underline transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/25 disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-[0_1px_2px_rgba(15,29,34,0.12)] hover:bg-brand-dark hover:text-white",
  secondary: "border border-stroke bg-white text-ink-1 shadow-[0_1px_2px_rgba(15,29,34,0.04)] hover:bg-canvas hover:text-ink-1",
  ghost: "text-ink-2 hover:bg-canvas hover:text-ink-1",
  danger: "bg-red-600 text-white hover:bg-red-700 hover:text-white",
  "danger-ghost": "text-red-600 hover:bg-red-50 hover:text-red-700",
};
const sizes: Record<Size, string> = { sm: "h-8 px-2.5 text-[13px]", md: "h-10 px-3.5 text-sm" };

export const buttonClass = (variant: Variant = "primary", size: Size = "md", className?: string) =>
  cn(base, variants[variant], sizes[size], className);

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function IconButton({ label, className, ...props }: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-canvas hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-brand/25 focus-visible:outline-none disabled:opacity-50 [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}
