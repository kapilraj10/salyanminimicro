"use client";

import { useEffect, useState } from "react";
import { Banknote, CircleDashed, Download, Eye, History, RefreshCw, RotateCcw, ShieldCheck, Smartphone, TriangleAlert, Wallet, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api, useAdminMutation, usePayments, useRoutesAll, useVehicles } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { useUrlState } from "@/lib/admin/use-url-state";
import { fmtDateTime, formatNumber, formatRs, routeLabel } from "@/lib/admin/format";
import { downloadCsv } from "@/lib/admin/csv";
import type { PaymentFilters, PaymentList, PaymentRow } from "@/lib/admin/types";
import { errorMessage, get, type Booking } from "@/lib/api";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { Badge, StatusBadge } from "@/components/admin/ui/badge";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { BlockSkeleton, EmptyState, ErrorState, TableSkeleton } from "@/components/admin/ui/states";
import { FilterBar, FilterControl, SearchInput, useDebounced } from "@/components/admin/ui/filters";
import { Input, Select } from "@/components/admin/ui/form";
import { Pagination } from "@/components/admin/ui/pagination";
import { StatCard } from "@/components/admin/ui/stat-card";
import { BookingDetailDialog, CancelBookingDialog } from "@/components/admin/bookings/BookingDialogs";
import { RowMenu } from "@/components/admin/bookings/RowMenu";
import { HistoryDialog, RefundDialog, ResolveDialog } from "./PaymentDialogs";

const KEYS = ["q", "from", "to", "vehicleId", "routeId", "method", "status", "page"] as const;
const STATUSES = ["PAID", "UNPAID", "PENDING", "FAILED", "REFUNDED", "REVIEW"] as const;
const PAGE_SIZE = 20;

export function PaymentsPage() {
  const { t } = useAdminT();
  const P = t.payments;
  const B = t.bookings;
  const [url, setUrl] = useUrlState(KEYS);
  const { data: routes } = useRoutesAll();
  const { data: vehicles } = useVehicles();

  const [qInput, setQInput] = useState(url.q);
  const debouncedQ = useDebounced(qInput.trim(), 350);
  useEffect(() => {
    if (debouncedQ !== url.q) setUrl({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced value
  }, [debouncedQ]);

  const filters: PaymentFilters = { ...url, page: Math.max(1, Number(url.page) || 1), pageSize: PAGE_SIZE };
  const { data, isLoading, isFetching, error, refetch } = usePayments(filters);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [historyOf, setHistoryOf] = useState<PaymentRow | null>(null);
  const [refundOf, setRefundOf] = useState<PaymentRow | null>(null);
  const [resolveOf, setResolveOf] = useState<PaymentRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const hasFilters = KEYS.some((k) => k !== "page" && url[k]);

  const invalidate = [["admin", "payments"], ["admin", "bookings"], ["admin", "booking"], ["admin", "trips"]];
  const verify = useAdminMutation(api.verifyPayment, { success: (r) => P.verified(t.status[r.state] ?? r.state), invalidate });
  const reconcile = useAdminMutation(api.reconcilePayments, { success: (r) => P.reconciled(r.checked, r.failed), invalidate });

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows: PaymentRow[] = [];
      for (let page = 1; ; page++) {
        const res = await get<PaymentList>("/payments", { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), page, pageSize: 500 });
        rows.push(...res.items);
        if (!res.items.length || rows.length >= res.total) break;
      }
      downloadCsv(
        `payments-${new Date().toISOString().slice(0, 10)}.csv`,
        ["Booking ID", "Ticket", "Passenger", "Phone", "Route", "Vehicle", "Departure", "Seats", "Method", "Amount", "Status", "pidx", "Reference", "Paid at", "Booked at", "Needs review"],
        rows.map((r) => [
          r.bookingId, r.ticketCode, r.passengerName, r.passengerPhone, routeLabel(r.route), r.vehicle, fmtDateTime(r.departureAt), r.seats.join(" "),
          r.method, r.amount, r.state, r.gateway?.pidx, r.reference, r.paidAt, r.createdAt, r.gateway?.needsReview ? r.gateway.reviewReason : "",
        ]),
      );
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const s = data?.summary;
  const cards = s && [
    { label: P.total, v: s.total, icon: Wallet },
    { label: P.cash, v: s.cash, icon: Banknote },
    { label: P.khalti, v: s.khalti, icon: Smartphone },
    { label: P.pending, v: s.pending, icon: CircleDashed },
    { label: P.failed, v: s.failed, icon: XCircle },
    { label: P.refunded, v: s.refunded, icon: RotateCcw },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={P.title}
        description={P.subtitle}
        actions={
          <>
            <Button variant="secondary" onClick={() => reconcile.mutate(undefined)} disabled={reconcile.isPending}>
              <RefreshCw /> {reconcile.isPending ? P.checking : P.reconcile}
            </Button>
            <Button variant="secondary" onClick={exportCsv} disabled={exporting || !data?.total}>
              <Download /> {exporting ? t.common.loading : t.common.export}
            </Button>
          </>
        }
      />

      {data?.environment === "sandbox" && <p className="m-0 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">{P.sandboxNote}</p>}
      {!!s?.review.count && url.status !== "REVIEW" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{P.reviewNotice(s.review.count)}</span>
          <Button size="sm" variant="secondary" onClick={() => setUrl({ status: "REVIEW" })}>{P.showReview}</Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        {cards
          ? cards.map(({ label, v, icon }) => <StatCard key={label} label={label} value={formatRs(v.amount)} icon={icon} hint={P.count(formatNumber(v.count))} />)
          : !error && [0, 1, 2, 3, 4, 5].map((i) => <BlockSkeleton key={i} className="h-[132px]" />)}
      </div>

      <Card>
        <FilterBar>
          <SearchInput label={t.common.search} value={qInput} onChange={setQInput} placeholder={P.searchPlaceholder} className="basis-full 2xl:basis-auto" />
          <FilterControl label={P.from} htmlFor="p-from">
            <Input id="p-from" type="date" value={url.from} max={url.to || undefined} onChange={(e) => setUrl({ from: e.target.value })} className="w-[150px]" />
          </FilterControl>
          <FilterControl label={P.to} htmlFor="p-to">
            <Input id="p-to" type="date" value={url.to} min={url.from || undefined} onChange={(e) => setUrl({ to: e.target.value })} className="w-[150px]" />
          </FilterControl>
          <FilterControl label={B.vehicle} htmlFor="p-vehicle">
            <Select id="p-vehicle" value={url.vehicleId} onChange={(e) => setUrl({ vehicleId: e.target.value })} className="w-[160px]">
              <option value="">{t.common.all}</option>
              {vehicles?.map((v) => <option key={v.id} value={v.id}>{v.plateNumber}</option>)}
            </Select>
          </FilterControl>
          <FilterControl label={B.route} htmlFor="p-route">
            <Select id="p-route" value={url.routeId} onChange={(e) => setUrl({ routeId: e.target.value })} className="w-[190px]">
              <option value="">{B.allRoutes}</option>
              {routes?.map((r) => <option key={r.id} value={r.id}>{routeLabel(r)}</option>)}
            </Select>
          </FilterControl>
          <FilterControl label={P.method} htmlFor="p-method">
            <Select id="p-method" value={url.method} onChange={(e) => setUrl({ method: e.target.value })} className="w-[120px]">
              <option value="">{t.common.all}</option>
              <option value="CASH">{P.methods.CASH}</option>
              <option value="KHALTI">{P.methods.KHALTI}</option>
            </Select>
          </FilterControl>
          <FilterControl label={t.common.status} htmlFor="p-status">
            <Select id="p-status" value={url.status} onChange={(e) => setUrl({ status: e.target.value })} className="w-[170px]">
              <option value="">{t.common.all}</option>
              {STATUSES.map((x) => <option key={x} value={x}>{P.filters[x]}</option>)}
            </Select>
          </FilterControl>
          {hasFilters && (
            <Button
              variant="ghost"
              onClick={() => {
                setQInput("");
                setUrl({ q: "", from: "", to: "", vehicleId: "", routeId: "", method: "", status: "" });
              }}
            >
              {t.common.clear}
            </Button>
          )}
        </FilterBar>

        {isLoading ? (
          <TableSkeleton cols={8} />
        ) : error ? (
          <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
        ) : !data?.items.length ? (
          <EmptyState icon={Wallet} title={hasFilters ? t.common.noResults : t.common.emptyTitle} description={P.empty} />
        ) : (
          <div className={isFetching ? "opacity-70 transition-opacity" : undefined}>
            <DataTable minWidth={1240}>
              <THead>
                <Th>{P.bookingRef}</Th>
                <Th>{B.passenger}</Th>
                <Th>{P.trip}</Th>
                <Th>{B.seats}</Th>
                <Th>{P.method}</Th>
                <Th align="right">{B.amount}</Th>
                <Th>{t.common.status}</Th>
                <Th>{P.transaction}</Th>
                <Th>{P.paidAt}</Th>
                <Th><span className="sr-only">{t.common.actions}</span></Th>
              </THead>
              <TBody>
                {data.items.map((r) => {
                  const g = r.gateway;
                  const refundable = g?.status === "COMPLETED" && !g.refundRequested;
                  return (
                    <Tr key={r.bookingId} onClick={() => setDetailId(r.bookingId)}>
                      <Td>
                        <span className="font-mono text-[13px] font-semibold text-brand">{r.ticketCode}</span>
                        <div className="font-mono text-[11px] text-ink-3">{r.bookingId}</div>
                      </Td>
                      <Td>
                        <div className="font-medium text-ink-1">{r.passengerName}</div>
                        <div className="text-xs text-ink-3">{r.passengerPhone}</div>
                      </Td>
                      <Td>
                        <div className="text-ink-1">{routeLabel(r.route)}</div>
                        <div className="text-xs whitespace-nowrap text-ink-3">{r.vehicle} · {fmtDateTime(r.departureAt)}</div>
                      </Td>
                      <Td className="tabular-nums">{r.seats.join(", ") || "—"}</Td>
                      <Td>{r.method ? (P.methods[r.method] ?? r.method) : "—"}</Td>
                      <Td align="right" className="font-semibold whitespace-nowrap text-ink-1 tabular-nums">{formatRs(r.amount)}</Td>
                      <Td>
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={r.state} label={t.status[r.state] ?? r.state} />
                          {g?.needsReview && <Badge tone="danger" icon={<TriangleAlert />}>{P.reasons[g.reviewReason ?? ""] ?? P.filters.REVIEW}</Badge>}
                          {g?.refundRequested && g.status === "COMPLETED" && <Badge tone="warning">{P.refundPending}</Badge>}
                        </div>
                      </Td>
                      <Td className="max-w-[190px] font-mono text-[12px] break-all">
                        <div className="text-ink-1">{g?.transactionId ?? r.reference ?? "—"}</div>
                        {g?.pidx && <div className="text-[11px] text-ink-3">pidx {g.pidx}</div>}
                      </Td>
                      <Td className="text-xs whitespace-nowrap">{r.paidAt ? fmtDateTime(r.paidAt) : "—"}</Td>
                      <Td align="right">
                        <span onClick={(e) => e.stopPropagation()}>
                          <RowMenu
                            label={`${t.common.actions} ${r.ticketCode}`}
                            actions={[
                              { label: t.common.view, icon: Eye, onClick: () => setDetailId(r.bookingId) },
                              { label: P.verify, icon: ShieldCheck, onClick: () => verify.mutate(g!.id), hidden: !g?.pidx },
                              { label: P.confirmCash, icon: Banknote, onClick: () => setDetailId(r.bookingId), hidden: !!g || r.state !== "UNPAID" || r.bookingStatus !== "CONFIRMED" },
                              { label: P.history, icon: History, onClick: () => setHistoryOf(r) },
                              { label: P.closeReview, icon: TriangleAlert, onClick: () => setResolveOf(r), hidden: !g?.needsReview },
                              { label: P.refund, icon: RotateCcw, onClick: () => setRefundOf(r), danger: true, hidden: !refundable },
                            ]}
                          />
                        </span>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </DataTable>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setUrl({ page: String(p) }, { resetPage: false })} />
          </div>
        )}
      </Card>

      <BookingDetailDialog id={detailId} onClose={() => setDetailId(null)} onCancel={setCancelTarget} />
      <CancelBookingDialog booking={cancelTarget} onClose={() => setCancelTarget(null)} />
      <HistoryDialog row={historyOf} onClose={() => setHistoryOf(null)} />
      {refundOf && <RefundDialog row={refundOf} onClose={() => setRefundOf(null)} />}
      {resolveOf && <ResolveDialog row={resolveOf} onClose={() => setResolveOf(null)} />}
    </div>
  );
}
