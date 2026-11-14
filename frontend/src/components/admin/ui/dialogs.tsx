"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAdminT } from "@/lib/admin/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/** Modal shell used for create/edit forms and detail views. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0",
          size === "md" && "sm:max-w-lg",
          size === "lg" && "sm:max-w-2xl",
          size === "xl" && "sm:max-w-4xl",
        )}
      >
        <div className="border-b border-stroke px-5 py-4 pr-12">
          <DialogTitle className="text-base font-semibold text-ink-1">{title}</DialogTitle>
          {description && <DialogDescription className="mt-1 text-[13px] text-ink-3">{description}</DialogDescription>}
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-stroke bg-canvas/60 px-5 py-3">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

/** Confirmation for destructive actions (replaces window.confirm). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  pending,
  tone = "danger",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
  tone?: "danger" | "primary";
  children?: React.ReactNode;
}) {
  const { t } = useAdminT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md" showCloseButton={false}>
        <div className="px-5 pt-5 pb-4">
          <DialogTitle className="text-base font-semibold text-ink-1">{title}</DialogTitle>
          {description && <DialogDescription className="mt-1.5 text-sm text-ink-3">{description}</DialogDescription>}
          {children && <div className="mt-4">{children}</div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-stroke bg-canvas/60 px-5 py-3">
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            {cancelLabel ?? t.common.cancel}
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} disabled={pending}>
            {pending ? t.common.saving : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
