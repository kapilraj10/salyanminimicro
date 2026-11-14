"use client";

import Link from "next/link";
import { ArrowRight, Bus, CalendarClock, Ticket, TicketCheck, Users, Wallet, BusFront, Wrench, CheckCircle2, Clock3, Ban } from "lucide-react";
import { useDashboardStats } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { bookingDisplayStatus, fmtDayShort, fmtTime, fmtDate, formatNumber, formatRs, formatRsShort, pctChange, relativeTime, routeLabel } from "@/lib/admin/format";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui/card";
import { StatCard } from "@/components/admin/ui/stat-card";
import { StatusBadge } from "@/components/admin/ui/badge";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/admin/ui/states";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { MeterList, TrendChart } from "@/components/admin/charts/TrendChart";
import { ActivityIcon } from "@/components/admin/shell/Notifications";
import { errorMessage } from "@/lib/api";
import { buttonClass } from "@/components/admin/ui/button";

export function DashboardPage() {
  const { t } = useAdminT();
  const { data, isLoading, error, refetch } = useDashboardStats();
  const d = t.dashboard;

  if (error && !data) {
    return (
      <Card>
        <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
      </Card>
    );
  }

  const c = data?.cards;
  const tableLabels = { show: d.showTable, hide: d.hideTable, x: t.common.date };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={d.title}
        description={d.subtitle}
        actions={
          <>
            <Link href="/admin/reports" className={buttonClass("secondary")}>{t.nav.reports}</Link>
            <Link href="/admin/trips" className={buttonClass("primary")}>
              <CalendarClock /> {t.trips.add}
            </Link>
          </>
        }
      />

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        {isLoading || !c ? (
          Array.from({ length: 6 }, (_, i) => <BlockSkeleton key={i} className="h-[132px]" />)
        ) : (
          <>
            <StatCard label={d.totalBookings} value={formatNumber(c.totalBookings)} icon={Ticket} hint={`${formatNumber(c.todayBookings)} ${t.common.today.toLowerCase()}`} />
            <StatCard
              label={d.todayBookings}
              value={formatNumber(c.todayBookings)}
              icon={TicketCheck}
              change={pctChange(c.todayBookings, c.yesterdayBookings)}
              changeLabel={d.vsYesterday}
              hint={`${formatNumber(c.yesterdayBookings)} ${d.vsYesterday}`}
            />
            <StatCard
              label={d.totalRevenue}
              value={formatRs(c.totalRevenue)}
              icon={Wallet}
              change={pctChange(c.revenueThisMonth, c.revenueLastMonth)}
              changeLabel={d.vsLastMonth}
              hint={d.paid(formatRs(c.paidRevenue))}
            />
            <StatCard label={d.activeTrips} value={formatNumber(c.activeTrips)} icon={CalendarClock} hint={d.upcoming} />
            <StatCard label={d.totalVehicles} value={formatNumber(c.totalVehicles)} icon={Bus} hint={d.activeOf(c.activeVehicles)} />
            <StatCard label={d.passengers} value={formatNumber(c.passengers)} icon={Users} hint={d.customers(c.customers)} />
          </>
        )}
      </div>

      {/* Trends */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={d.bookingTrend} subtitle={d.bookingTrendSub} />
          {data ? (
            <TrendChart
              data={data.trend}
              xKey="day"
              yKey="bookings"
              kind="area"
              seriesLabel={t.reports.bookings}
              formatX={fmtDayShort}
              formatY={formatNumber}
              tableLabels={tableLabels}
            />
          ) : (
            <BlockSkeleton className="mx-5 mb-5 h-[240px]" />
          )}
        </Card>
        <Card>
          <CardHeader title={d.revenueTrend} subtitle={d.revenueTrendSub} />
          {data ? (
            <TrendChart
              data={data.trend}
              xKey="day"
              yKey="revenue"
              kind="bar"
              seriesLabel={t.reports.revenue}
              formatX={fmtDayShort}
              formatY={formatRs}
              formatYAxis={formatRsShort}
              tableLabels={tableLabels}
            />
          ) : (
            <BlockSkeleton className="mx-5 mb-5 h-[240px]" />
          )}
        </Card>
      </div>

      {/* Recent bookings + status */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title={d.recentBookings}
            action={
              <Link href="/admin/bookings" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand no-underline hover:underline">
                {d.viewAll} <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          {!data ? (
            <BlockSkeleton className="mx-5 mb-5 h-56" />
          ) : data.recentBookings.length === 0 ? (
            <EmptyState title={d.noBookings} icon={Ticket} />
          ) : (
            <DataTable minWidth={620}>
              <THead>
                <Th>{t.bookings.ticket}</Th>
                <Th>{t.bookings.passenger}</Th>
                <Th>{t.bookings.route}</Th>
                <Th align="right">{t.bookings.amount}</Th>
                <Th>{t.common.status}</Th>
              </THead>
              <TBody>
                {data.recentBookings.map((b) => {
                  const st = bookingDisplayStatus(b);
                  return (
                    <Tr key={b.id}>
                      <Td>
                        <Link href={`/admin/bookings?q=${b.ticketCode}`} className="font-mono text-[13px] font-semibold text-brand no-underline hover:underline">
                          {b.ticketCode}
                        </Link>
                        <div className="text-xs text-ink-3">{relativeTime(b.createdAt)}</div>
                      </Td>
                      <Td>
                        <div className="font-medium text-ink-1">{b.passengerName}</div>
                        <div className="text-xs text-ink-3">{b.passengerPhone}</div>
                      </Td>
                      <Td>
                        <div className="text-ink-1">{routeLabel(b.trip.route)}</div>
                        <div className="text-xs text-ink-3">{fmtDate(b.trip.departureAt)}, {fmtTime(b.trip.departureAt)}</div>
                      </Td>
                      <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(b.totalAmount)}</Td>
                      <Td><StatusBadge status={st} label={t.status[st]} /></Td>
                    </Tr>
                  );
                })}
              </TBody>
            </DataTable>
          )}
        </Card>

        <Card>
          <CardHeader title={d.statusDistribution} subtitle={d.statusDistributionSub} />
          <div className="px-5 pb-5">
            {!data ? (
              <BlockSkeleton className="h-40" />
            ) : (
              (() => {
                const by = Object.fromEntries(data.statusDistribution.map((s) => [s.status, s.count]));
                const total = data.statusDistribution.reduce((a, s) => a + s.count, 0);
                if (!total) return <EmptyState title={d.noBookings} icon={Ticket} className="py-6" />;
                const row = (k: string, Icon: React.ComponentType<{ className?: string }>, bar: string) => ({
                  key: k,
                  value: by[k] ?? 0,
                  barClass: bar,
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-3.5 text-ink-3" />
                      {t.status[k]}
                    </span>
                  ),
                });
                return (
                  <MeterList
                    total={total}
                    rows={[
                      row("CONFIRMED", CheckCircle2, "bg-emerald-600"),
                      row("COMPLETED", CheckCircle2, "bg-sky-600"),
                      row("PENDING", Clock3, "bg-amber-500"),
                      row("CANCELLED", Ban, "bg-red-500"),
                    ]}
                  />
                );
              })()
            )}
          </div>
        </Card>
      </div>

      {/* Trips, fleet, activity */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader
            title={d.upcomingTrips}
            action={
              <Link href="/admin/trips" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand no-underline hover:underline">
                {d.viewAll} <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          {!data ? (
            <BlockSkeleton className="mx-5 mb-5 h-56" />
          ) : data.upcomingTrips.length === 0 ? (
            <EmptyState title={d.noTrips} icon={CalendarClock} />
          ) : (
            <ul className="m-0 list-none divide-y divide-stroke-soft p-0 pb-2">
              {data.upcomingTrips.map((trip) => {
                const pct = Math.round((trip.bookedCount / trip.vehicle.seatCapacity) * 100);
                return (
                  <li key={trip.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-canvas py-1.5 text-center">
                      <span className="text-[11px] font-semibold text-ink-3 uppercase">{fmtDate(trip.departureAt).split(" ").slice(0, 2).join(" ")}</span>
                      <span className="text-[13px] font-bold text-ink-1">{fmtTime(trip.departureAt)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-[13.5px] font-semibold text-ink-1">{routeLabel(trip.route)}</p>
                      <p className="m-0 truncate text-xs text-ink-3">{trip.vehicle.plateNumber}</p>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stroke-soft">
                        <div className="h-full rounded-full bg-brand-mid" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-ink-2 tabular-nums">
                      {trip.bookedCount}/{trip.vehicle.seatCapacity}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title={d.vehicleAvailability}
            subtitle={d.vehicleAvailabilitySub}
            action={
              <Link href="/admin/vehicles" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand no-underline hover:underline">
                {d.viewAll} <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          <div className="px-5 pb-5">
            {!data ? (
              <BlockSkeleton className="h-40" />
            ) : (
              (() => {
                const v = data.vehicleAvailability;
                const total = v.onTripToday + v.available + v.inactive;
                if (!total) return <EmptyState title={t.vehicles.empty} icon={Bus} className="py-6" />;
                return (
                  <>
                    <div className="mb-5 grid grid-cols-3 gap-2">
                      {[
                        { label: d.onTrip, value: v.onTripToday, Icon: BusFront },
                        { label: d.available, value: v.available, Icon: CheckCircle2 },
                        { label: d.inactiveVehicles, value: v.inactive, Icon: Wrench },
                      ].map(({ label, value, Icon }) => (
                        <div key={label} className="rounded-lg border border-stroke-soft bg-canvas/60 p-3">
                          <Icon className="mb-1.5 size-4 text-ink-3" aria-hidden="true" />
                          <p className="m-0 text-xl font-bold text-ink-1 tabular-nums">{value}</p>
                          <p className="m-0 text-xs text-ink-3">{label}</p>
                        </div>
                      ))}
                    </div>
                    <MeterList
                      total={total}
                      rows={[
                        { key: "on", label: d.onTrip, value: v.onTripToday, barClass: "bg-brand" },
                        { key: "av", label: d.available, value: v.available, barClass: "bg-emerald-600" },
                        { key: "in", label: d.inactiveVehicles, value: v.inactive, barClass: "bg-slate-400" },
                      ]}
                    />
                  </>
                );
              })()
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader title={d.activity} />
          {!data ? (
            <BlockSkeleton className="mx-5 mb-5 h-56" />
          ) : data.activity.length === 0 ? (
            <EmptyState title={d.noActivity} />
          ) : (
            <ol className="m-0 list-none p-0 pb-3">
              {data.activity.slice(0, 7).map((a, i) => (
                <li key={i} className="relative flex gap-3 px-5 py-2.5">
                  <ActivityIcon type={a.type} />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-[13px] font-medium text-ink-1">{a.title}</p>
                    <p className="m-0 truncate text-xs text-ink-3">{a.detail}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-ink-3">{relativeTime(a.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
