"use client";

import { useState } from "react";
import { Ban, Download, Ticket, Users, Wallet } from "lucide-react";
import { useReports } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { fmtDayShort, fmtMonth, formatNumber, formatRs, formatRsShort, nepalToday, nepalYmd, routeLabel } from "@/lib/admin/format";
import { downloadCsv } from "@/lib/admin/csv";
import { errorMessage } from "@/lib/api";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { StatCard } from "@/components/admin/ui/stat-card";
import { StatusBadge } from "@/components/admin/ui/badge";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/admin/ui/states";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { FilterControl, Segmented } from "@/components/admin/ui/filters";
import { Input } from "@/components/admin/ui/form";
import { TrendChart } from "@/components/admin/charts/TrendChart";

const daysAgo = (n: number) => nepalYmd(new Date(Date.now() - n * 86400000));

export function ReportsPage() {
  const { t } = useAdminT();
  const R = t.reports;
  const [preset, setPreset] = useState<"7" | "30" | "90" | "custom">("30");
  const [range, setRange] = useState({ from: daysAgo(29), to: nepalToday() });
  const { data, isLoading, error, refetch, isFetching } = useReports(range.from, range.to);
  const tableLabels = { show: t.dashboard.showTable, hide: t.dashboard.hideTable, x: t.common.date };

  const pick = (p: typeof preset) => {
    setPreset(p);
    if (p !== "custom") setRange({ from: daysAgo(Number(p) - 1), to: nepalToday() });
  };
  const exportBtn = (onClick: () => void) => (
    <Button variant="secondary" size="sm" onClick={onClick} disabled={!data}>
      <Download /> CSV
    </Button>
  );
  const suffix = `${range.from}_${range.to}`;

  const totals = data?.daily.reduce(
    (a, d) => ({ bookings: a.bookings + d.bookings, revenue: a.revenue + d.revenue, seats: a.seats + d.seats, cancelled: a.cancelled + d.cancelled }),
    { bookings: 0, revenue: 0, seats: 0, cancelled: 0 },
  );
  const maxRouteRevenue = Math.max(1, ...(data?.routes.map((r) => r.revenue) ?? [1]));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={R.title} description={R.subtitle} />

      <Card className="flex flex-wrap items-end gap-3 p-4">
        <Segmented
          label={R.title}
          value={preset}
          onChange={pick}
          options={[
            { value: "7", label: "7d" },
            { value: "30", label: "30d" },
            { value: "90", label: "90d" },
            { value: "custom", label: "Custom" },
          ]}
        />
        <FilterControl label={t.common.from} htmlFor="r-from">
          <Input id="r-from" type="date" value={range.from} max={range.to}
            onChange={(e) => { setPreset("custom"); if (e.target.value) setRange((r) => ({ ...r, from: e.target.value })); }} className="w-[160px]" />
        </FilterControl>
        <FilterControl label={t.common.to} htmlFor="r-to">
          <Input id="r-to" type="date" value={range.to} min={range.from}
            onChange={(e) => { setPreset("custom"); if (e.target.value) setRange((r) => ({ ...r, to: e.target.value })); }} className="w-[160px]" />
        </FilterControl>
        {isFetching && <span className="pb-2.5 text-xs text-ink-3">{t.common.loading}</span>}
      </Card>

      {error && !data ? (
        <Card><ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} /></Card>
      ) : isLoading || !data || !totals ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <BlockSkeleton key={i} className="h-[132px]" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={R.bookings} value={formatNumber(totals.bookings)} icon={Ticket} hint={`${range.from} → ${range.to}`} />
            <StatCard label={R.revenue} value={formatRs(totals.revenue)} icon={Wallet} hint={`${range.from} → ${range.to}`} />
            <StatCard label={R.seats} value={formatNumber(totals.seats)} icon={Users} hint={`${range.from} → ${range.to}`} />
            <StatCard label={R.cancelled} value={formatNumber(totals.cancelled)} icon={Ban} hint={`${range.from} → ${range.to}`} />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader
                title={R.daily}
                subtitle={`${range.from} → ${range.to}`}
                action={exportBtn(() =>
                  downloadCsv(`daily-${suffix}.csv`, ["Date", "Bookings", "Seats", "Revenue", "Cancelled"], data.daily.map((d) => [d.day, d.bookings, d.seats, d.revenue, d.cancelled])),
                )}
              />
              <TrendChart data={data.daily} xKey="day" yKey="bookings" kind="bar" seriesLabel={R.bookings} formatX={fmtDayShort} formatY={formatNumber} tableLabels={tableLabels} />
            </Card>
            <Card>
              <CardHeader
                title={R.monthly}
                subtitle={R.monthlySub}
                action={exportBtn(() =>
                  downloadCsv("monthly.csv", ["Month", "Bookings", "Revenue", "Cancelled"], data.monthly.map((m) => [m.month, m.bookings, m.revenue, m.cancelled])),
                )}
              />
              {data.monthly.length ? (
                <TrendChart data={data.monthly} xKey="month" yKey="revenue" kind="bar" seriesLabel={R.revenue} formatX={fmtMonth} formatY={formatRs} formatYAxis={formatRsShort} tableLabels={{ ...tableLabels, x: "Month" }} />
              ) : (
                <EmptyState title={t.common.emptyTitle} />
              )}
            </Card>
          </div>

          <Card>
            <CardHeader
              title={R.routes}
              subtitle={`${range.from} → ${range.to}`}
              action={exportBtn(() =>
                downloadCsv(`routes-${suffix}.csv`, ["Route", "Trips", "Bookings", "Seats", "Revenue"], data.routes.map((r) => [routeLabel(r), r.trips, r.bookings, r.seats, r.revenue])),
              )}
            />
            <DataTable minWidth={720}>
              <THead>
                <Th>{t.bookings.route}</Th>
                <Th align="right">{R.trips}</Th>
                <Th align="right">{R.bookings}</Th>
                <Th align="right">{R.seats}</Th>
                <Th align="right">{R.revenue}</Th>
                <Th className="w-[28%]">&nbsp;</Th>
              </THead>
              <TBody>
                {data.routes.map((r) => (
                  <Tr key={r.id}>
                    <Td className="font-medium text-ink-1">{routeLabel(r)}</Td>
                    <Td align="right" className="tabular-nums">{r.trips}</Td>
                    <Td align="right" className="tabular-nums">{r.bookings}</Td>
                    <Td align="right" className="tabular-nums">{r.seats}</Td>
                    <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(r.revenue)}</Td>
                    <Td>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-stroke-soft" aria-hidden="true">
                        <div className="h-full rounded-full bg-brand-mid" style={{ width: `${(r.revenue / maxRouteRevenue) * 100}%` }} />
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </DataTable>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader
                title={R.vehicles}
                subtitle={R.vehiclesSub}
                action={exportBtn(() =>
                  downloadCsv(`vehicles-${suffix}.csv`, ["Vehicle", "Trips", "Seats sold", "Seats offered", "Utilization %"], data.vehicles.map((v) => [v.plateNumber, v.trips, v.seats, v.capacity, v.utilization])),
                )}
              />
              <DataTable minWidth={560}>
                <THead>
                  <Th>{t.bookings.vehicle}</Th>
                  <Th align="right">{R.trips}</Th>
                  <Th align="right">{R.seats}</Th>
                  <Th align="right">{R.capacity}</Th>
                  <Th>{R.utilization}</Th>
                </THead>
                <TBody>
                  {data.vehicles.map((v) => (
                    <Tr key={v.id}>
                      <Td className="font-medium whitespace-nowrap text-ink-1">{v.plateNumber}</Td>
                      <Td align="right" className="tabular-nums">{v.trips}</Td>
                      <Td align="right" className="tabular-nums">{v.seats}</Td>
                      <Td align="right" className="tabular-nums">{v.capacity}</Td>
                      <Td>
                        <div className="flex min-w-28 items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-stroke-soft" aria-hidden="true">
                            <div className="h-full rounded-full bg-brand-mid" style={{ width: `${Math.min(v.utilization, 100)}%` }} />
                          </div>
                          <span className="w-12 text-right text-xs font-semibold text-ink-2 tabular-nums">{v.utilization}%</span>
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </DataTable>
            </Card>
            <Card>
              <CardHeader
                title={R.payments}
                subtitle={`${range.from} → ${range.to}`}
                action={exportBtn(() =>
                  downloadCsv(`payments-${suffix}.csv`, ["Payment status", "Method", "Count", "Amount"], data.payments.map((p) => [p.paymentStatus, p.paymentMethod ?? "", p.count, p.amount])),
                )}
              />
              {data.payments.length === 0 ? (
                <EmptyState title={t.common.emptyTitle} />
              ) : (
                <DataTable minWidth={420}>
                  <THead>
                    <Th>{t.common.status}</Th>
                    <Th>{t.payments.method}</Th>
                    <Th align="right">{R.count}</Th>
                    <Th align="right">{R.total}</Th>
                  </THead>
                  <TBody>
                    {data.payments.map((p) => (
                      <Tr key={`${p.paymentStatus}-${p.paymentMethod}`}>
                        <Td><StatusBadge status={p.paymentStatus} label={t.status[p.paymentStatus]} /></Td>
                        <Td>{p.paymentMethod ?? "—"}</Td>
                        <Td align="right" className="tabular-nums">{p.count}</Td>
                        <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(p.amount)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </DataTable>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
