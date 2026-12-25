"use client";

import { useState } from "react";
import { api, useAdminMutation, usePaymentHistory } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { fmtDateTime, formatRs } from "@/lib/admin/format";
import type { PaymentRow } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api";
import { ConfirmDialog, Modal } from "@/components/admin/ui/dialogs";
import { Field, Input, Textarea } from "@/components/admin/ui/form";
import { BlockSkeleton, ErrorState } from "@/components/admin/ui/states";

const INVALIDATE = [["admin", "payments"], ["admin", "bookings"], ["admin", "booking"], ["admin", "trips"]];

export function HistoryDialog({ row, onClose }: { row: PaymentRow | null; onClose: () => void }) {
  const { t } = useAdminT();
  const P = t.payments;
  const { data, error, refetch } = usePaymentHistory(row?.bookingId ?? null);
  return (
    <Modal open={!!row} onOpenChange={(o) => !o && onClose()} title={P.history} description={row ? `${row.ticketCode} · ${P.historyNote}` : undefined} size="lg">
      {error ? (
        <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
      ) : !data ? (
        <BlockSkeleton className="h-40" />
      ) : !data.length ? (
        <p className="m-0 text-sm text-ink-3">{P.noHistory}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col divide-y divide-stroke-soft p-0">
          {data.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <p className="m-0 flex flex-wrap justify-between gap-x-3 text-sm font-semibold text-ink-1">
                {P.events[e.action] ?? e.action}
                <span className="font-normal text-ink-3">{fmtDateTime(e.createdAt)}</span>
              </p>
              <p className="m-0 text-xs text-ink-3">{e.actor ?? P.system}</p>
              <p className="m-0 text-xs break-words text-ink-2">
                {Object.entries(e.detail)
                  .filter(([, v]) => v !== null && v !== "")
                  .map(([k, v]) => `${k}: ${k === "amount" ? formatRs(Number(v) / 100) : String(v)}`)
                  .join(" · ")}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

export function RefundDialog({ row, onClose }: { row: PaymentRow; onClose: () => void }) {
  const { t } = useAdminT();
  const P = t.payments;
  const [reason, setReason] = useState("");
  const [mobile, setMobile] = useState("");
  const refund = useAdminMutation(api.refundPayment, {
    success: (r) => (r.status === "REFUNDED" ? P.refundDone : P.refundPending),
    invalidate: INVALIDATE,
    onSuccess: onClose,
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={P.refundTitle(formatRs(row.amount))}
      description={`${row.ticketCode} · ${row.passengerName}. ${P.refundBody}`}
      confirmLabel={P.refund}
      pending={refund.isPending}
      onConfirm={() => refund.mutate({ id: row.gateway!.id, reason: reason.trim(), mobile: mobile.trim() || undefined })}
    >
      <div className="flex flex-col gap-3">
        <Field label={t.bookings.reason} htmlFor="refund-reason">
          <Textarea id="refund-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
        </Field>
        <Field label={P.refundMobile} htmlFor="refund-mobile" optional={t.common.optional} hint={P.refundMobileHint}>
          <Input id="refund-mobile" type="tel" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </Field>
      </div>
    </ConfirmDialog>
  );
}

export function ResolveDialog({ row, onClose }: { row: PaymentRow; onClose: () => void }) {
  const { t } = useAdminT();
  const P = t.payments;
  const [note, setNote] = useState("");
  const resolve = useAdminMutation(api.resolvePayment, { success: t.common.saved, invalidate: INVALIDATE, onSuccess: onClose });
  return (
    <ConfirmDialog
      open
      tone="primary"
      onOpenChange={(o) => !o && onClose()}
      title={P.closeReview}
      description={`${row.ticketCode} · ${P.reasons[row.gateway?.reviewReason ?? ""] ?? ""}. ${P.closeReviewBody}`}
      confirmLabel={P.closeReview}
      pending={resolve.isPending}
      onConfirm={() => resolve.mutate({ id: row.gateway!.id, note: note.trim() })}
    >
      <Field label={P.note} htmlFor="resolve-note">
        <Textarea id="resolve-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="min-h-20" />
      </Field>
    </ConfirmDialog>
  );
}
