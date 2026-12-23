"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Download, Eye, Printer, Ticket, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useBookings, useRoutesAll } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { useUrlState } from "@/lib/admin/use-url-state";
import { bookingDisplayStatus, fmtDate, fmtTime, formatRs, relativeTime, routeLabel } from "@/lib/admin/format";
import { downloadCsv } from "@/lib/admin/csv";
import type { BookingDisplayStatus, BookingFilters, Paged } from "@/lib/admin/types";
import { errorMessage, get, type Booking } from "@/lib/api";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { StatusBadge } from "@/components/admin/ui/badge";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/admin/ui/states";
import { FilterBar, FilterControl, SearchInput, useDebounced } from "@/components/admin/ui/filters";
import { Input, Select } from "@/components/admin/ui/form";
import { Pagination } from "@/components/admin/ui/pagination";
import { BookingDetailDialog, CancelBookingDialog } from "./BookingDialogs";
import { RowMenu } from "./RowMenu";

const KEYS = ["q", "date", "routeId", "status", "paymentStatus", "page"] as const;
const PAGE_SIZE = 20;

export function BookingsPage({
  title,
  description,
  defaultPayment,
  paymentsView = false,
  intro,
}: {
  title?: string;
  description?: string;
  defaultPayment?: BookingFilters["paymentStatus"];
  /** Payments page reuses this table with a payment-focused column set. */
  paymentsView?: boolean;
  /** Extra content between the page header and the table. */
  intro?: React.ReactNode;
}) {
  const { t } = useAdminT();
  const router = useRouter();
  const [url, setUrl] = useUrlState(KEYS);
  const { data: routes } = useRoutesAll();

  // Search box: local state, debounced into the URL; follows external URL changes (header search).
  const [qInput, setQInput] = useState(url.q);
  const [prevUrlQ, setPrevUrlQ] = useState(url.q);
  if (url.q !== prevUrlQ) {
    setPrevUrlQ(url.q);
    setQInput(url.q);
  }
  const debouncedQ = useDebounced(qInput.trim(), 350);
  useEffect(() => {
    if (debouncedQ !== url.q) setUrl({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced value
  }, [debouncedQ]);

  const filters: BookingFilters = {
    q: url.q || undefined,
    date: url.date || undefined,
    routeId: url.routeId || undefined,
    status: (url.status || undefined) as BookingDisplayStatus | undefined,
    paymentStatus: (url.paymentStatus || defaultPayment || undefined) as BookingFilters["paymentStatus"],
    page: Math.max(1, Number(url.page) || 1),
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching, error, refetch } = useBookings(filters);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [exporting, setExporting] = useState(false);
  const hasFilters = !!(url.q || url.date || url.routeId || url.status || url.paymentStatus);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows: Booking[] = [];
      for (let page = 1; page <= 20; page++) {
        const res = await get<Paged<Booking>>("/bookings", { ...filters, page, pageSize: 100 });
        rows.push(...res.items);
        if (rows.length >= res.total) break;
      }
      downloadCsv(
        `${paymentsView ? "payments" : "bookings"}-${new Date().toISOString().slice(0, 10)}.csv`,
        ["Ticket", "Passenger", "Phone", "Route", "Departure", "Vehicle", "Seats", "Amount", "Booking status", "Payment status", "Method", "Reference", "Paid at", "Booked at", "Cancel reason"],
        rows.map((b) => [
          b.ticketCode,
          b.passengerName,
          b.passengerPhone,
          routeLabel(b.trip.route),
          `${fmtDate(b.trip.departureAt)} ${fmtTime(b.trip.departureAt)}`,
          b.trip.vehicle.plateNumber,
          b.seats.map((s) => s.seatNumber).join(" "),
          b.totalAmount,
          bookingDisplayStatus(b),
          b.paymentStatus,
          b.paymentMethod,
          b.paymentRef,
          b.paidAt,
          b.createdAt,
          b.cancelReason,
        ]),
      );
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const B = t.bookings;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={title ?? B.title}
        description={description ?? B.subtitle}
        actions={
          <>
          {!paymentsView && <Button onClick={() => router.push("/admin/trips")}><Ticket /> {t.trips.bookSeat}</Button>}
          <Button variant="secondary" onClick={exportCsv} disabled={exporting || !data?.total}>
            <Download /> {exporting ? t.common.loading : t.common.export}
          </Button>
          </>
        }
      />
      {intro}

      <Card>
        <FilterBar>
          <SearchInput label={t.common.search} value={qInput} onChange={setQInput} placeholder={B.searchPlaceholder} className="basis-full sm:basis-auto" />
          <FilterControl label={B.travelDate} htmlFor="f-date">
            <Input id="f-date" type="date" value={url.date} onChange={(e) => setUrl({ date: e.target.value })} className="w-[160px]" />
          </FilterControl>
          <FilterControl label={B.route} htmlFor="f-route">
            <Select id="f-route" value={url.routeId} onChange={(e) => setUrl({ routeId: e.target.value })} className="w-[190px]">
              <option value="">{B.allRoutes}</option>
              {routes?.map((r) => (
                <option key={r.id} value={r.id}>{routeLabel(r)}</option>
              ))}
            </Select>
          </FilterControl>
          {!paymentsView && (
            <FilterControl label={t.common.status} htmlFor="f-status">
              <Select id="f-status" value={url.status} onChange={(e) => setUrl({ status: e.target.value })} className="w-[150px]">
                <option value="">{t.common.all}</option>
                {(["CONFIRMED", "PENDING", "COMPLETED", "CANCELLED"] as const).map((s) => (
                  <option key={s} value={s}>{t.status[s]}</option>
                ))}
              </Select>
            </FilterControl>
          )}
          <FilterControl label={B.payment} htmlFor="f-pay">
            <Select
              id="f-pay"
              value={url.paymentStatus || defaultPayment || ""}
              onChange={(e) => setUrl({ paymentStatus: e.target.value })}
              className="w-[150px]"
            >
              {!defaultPayment && <option value="">{t.common.all}</option>}
              {(["PAID", "UNPAID", "REFUNDED"] as const).map((s) => (
                <option key={s} value={s}>{t.status[s]}</option>
              ))}
            </Select>
          </FilterControl>
          {hasFilters && (
            <Button
              variant="ghost"
              onClick={() => {
                setQInput("");
                setUrl({ q: "", date: "", routeId: "", status: "", paymentStatus: "" });
              }}
            >
              {t.common.clear}
            </Button>
          )}
        </FilterBar>

        {isLoading ? (
          <TableSkeleton cols={6} />
        ) : error ? (
          <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
        ) : !data?.items.length ? (
          <EmptyState
            icon={paymentsView ? Wallet : Ticket}
            title={hasFilters ? t.common.noResults : t.common.emptyTitle}
            description={hasFilters ? undefined : paymentsView ? t.payments.empty : B.noBookings}
          />
        ) : (
          <div className={isFetching ? "opacity-70 transition-opacity" : undefined}>
            <DataTable minWidth={paymentsView ? 900 : 1180}>
              <THead>
                {paymentsView ? (
                  <>
                    <Th>{t.payments.transaction}</Th>
                    <Th>{t.payments.bookingRef}</Th>
                    <Th>{B.passenger}</Th>
                    <Th>{t.payments.gateway}</Th>
                    <Th>{t.payments.method}</Th>
                    <Th align="right">{B.amount}</Th>
                    <Th>{t.common.status}</Th>
                    <Th><span className="sr-only">{t.common.actions}</span></Th>
                  </>
                ) : (
                  <>
                    <Th>{B.ticket}</Th>
                    <Th>{B.passenger}</Th>
                    <Th>{B.route}</Th>
                    <Th>{B.travel}</Th>
                    <Th>{B.vehicle}</Th>
                    <Th>{B.seats}</Th>
                    <Th align="right">{B.amount}</Th>
                    <Th>{B.payment}</Th>
                    <Th>{B.booking}</Th>
                    <Th><span className="sr-only">{t.common.actions}</span></Th>
                  </>
                )}
              </THead>
              <TBody>
                {data.items.map((b) => {
                  const st = bookingDisplayStatus(b);
                  const menu = (
                    <RowMenu
                      label={`${t.common.actions} ${b.ticketCode}`}
                      actions={[
                        { label: t.common.view, icon: Eye, onClick: () => setDetailId(b.id) },
                        { label: B.printTicket, icon: Printer, onClick: () => router.push(`/admin/bookings/print?id=${b.id}`) },
                        { label: B.recordPayment, icon: Wallet, onClick: () => setDetailId(b.id), hidden: b.paymentStatus !== "UNPAID" || b.status === "CANCELLED" },
                        { label: B.cancelBooking, icon: Ban, onClick: () => setCancelTarget(b), danger: true, hidden: b.status === "CANCELLED" },
                      ]}
                    />
                  );
                  return paymentsView ? (
                    <Tr key={b.id} onClick={() => setDetailId(b.id)}>
                      <Td className="font-mono text-[13px] text-ink-1">{b.paymentRef || "—"}</Td>
                      <Td>
                        <span className="font-mono text-[13px] font-semibold text-brand">{b.ticketCode}</span>
                        <div className="text-xs text-ink-3">{b.paidAt ? fmtDate(b.paidAt) + ", " + fmtTime(b.paidAt) : relativeTime(b.createdAt)}</div>
                      </Td>
                      <Td>
                        <div className="font-medium text-ink-1">{b.passengerName}</div>
                        <div className="text-xs text-ink-3">{b.passengerPhone}</div>
                      </Td>
                      <Td>{b.paymentMethod ? t.payments.counterGateway : "—"}</Td>
                      <Td>{b.paymentMethod ?? "—"}</Td>
                      <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(b.totalAmount)}</Td>
                      <Td><StatusBadge status={b.paymentStatus} label={t.status[b.paymentStatus]} /></Td>
                      <Td align="right">
                        <span onClick={(e) => e.stopPropagation()}>{menu}</span>
                      </Td>
                    </Tr>
                  ) : (
                    <Tr key={b.id} onClick={() => setDetailId(b.id)}>
                      <Td>
                        <span className="font-mono text-[13px] font-semibold text-brand">{b.ticketCode}</span>
                        <div className="text-xs text-ink-3">{relativeTime(b.createdAt)}</div>
                      </Td>
                      <Td>
                        <div className="font-medium text-ink-1">{b.passengerName}</div>
                        <div className="text-xs text-ink-3">{b.passengerPhone}</div>
                      </Td>
                      <Td className="text-ink-1">{routeLabel(b.trip.route)}</Td>
                      <Td>
                        <div className="text-ink-1">{fmtDate(b.trip.departureAt)}</div>
                        <div className="text-xs text-ink-3">{fmtTime(b.trip.departureAt)}</div>
                      </Td>
                      <Td className="whitespace-nowrap">{b.trip.vehicle.plateNumber}</Td>
                      <Td className="tabular-nums">{b.seats.map((s) => s.seatNumber).join(", ") || "—"}</Td>
                      <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(b.totalAmount)}</Td>
                      <Td><StatusBadge status={b.paymentStatus} label={t.status[b.paymentStatus]} /></Td>
                      <Td><StatusBadge status={st} label={t.status[st]} /></Td>
                      <Td align="right">
                        <span onClick={(e) => e.stopPropagation()}>{menu}</span>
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

      <BookingDetailDialog id={detailId} onClose={() => setDetailId(null)} onCancel={(b) => setCancelTarget(b)} />
      <CancelBookingDialog booking={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  );
}
