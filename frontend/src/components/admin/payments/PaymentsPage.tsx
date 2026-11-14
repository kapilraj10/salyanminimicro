"use client";

import { useState } from "react";
import { CircleDashed, Info, RotateCcw, Wallet } from "lucide-react";
import { useReports } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { formatNumber, formatRs, nepalToday, nepalYmd } from "@/lib/admin/format";
import { StatCard } from "@/components/admin/ui/stat-card";
import { BlockSkeleton } from "@/components/admin/ui/states";
import { BookingsPage } from "@/components/admin/bookings/BookingsPage";

function Summary() {
  const { t } = useAdminT();
  const P = t.payments;
  // Fixed for the lifetime of the page: the last 12 months.
  const [range] = useState(() => ({ from: nepalYmd(new Date(Date.now() - 364 * 86400000)), to: nepalToday() }));
  const { data } = useReports(range.from, range.to);
  const sum = (status: string) =>
    (data?.payments ?? []).filter((p) => p.paymentStatus === status).reduce((a, p) => ({ count: a.count + p.count, amount: a.amount + p.amount }), { count: 0, amount: 0 });
  const paid = sum("PAID");
  const unpaid = sum("UNPAID");
  const refunded = sum("REFUNDED");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {!data ? (
          [0, 1, 2].map((i) => <BlockSkeleton key={i} className="h-[132px]" />)
        ) : (
          <>
            <StatCard label={P.collected} value={formatRs(paid.amount)} icon={Wallet} hint={`${formatNumber(paid.count)} ${t.nav.bookings.toLowerCase()} · 12 mo`} />
            <StatCard label={P.unpaid} value={formatRs(unpaid.amount)} icon={CircleDashed} hint={`${formatNumber(unpaid.count)} ${t.nav.bookings.toLowerCase()} · 12 mo`} />
            <StatCard label={P.refunded} value={formatRs(refunded.amount)} icon={RotateCcw} hint={`${formatNumber(refunded.count)} ${t.nav.bookings.toLowerCase()} · 12 mo`} />
          </>
        )}
      </div>
      <div className="flex gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] text-sky-900">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="m-0">{P.gatewayNote}</p>
      </div>
    </div>
  );
}

export function PaymentsPage() {
  const { t } = useAdminT();
  return <BookingsPage paymentsView defaultPayment="PAID" title={t.payments.title} description={t.payments.subtitle} intro={<Summary />} />;
}
