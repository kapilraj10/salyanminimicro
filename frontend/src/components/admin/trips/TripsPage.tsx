"use client";

import { BookingForm } from "@/app/book/BookTrip";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Armchair, Ban, CalendarClock, CheckCheck, Pencil, Plus, Send, Ticket } from "lucide-react";
import { useAdminMutation, api, useRoutesAll, useTrips, useVehicles } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { useUrlState } from "@/lib/admin/use-url-state";
import { fmtDate, fmtTime, formatRs, nepalHm, nepalToday, nepalYmd, routeLabel } from "@/lib/admin/format";
import { errorMessage, type Trip, type TripStatus } from "@/lib/api";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { StatusBadge } from "@/components/admin/ui/badge";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/admin/ui/states";
import { FilterBar, FilterControl, Segmented } from "@/components/admin/ui/filters";
import { ConfirmDialog, Modal } from "@/components/admin/ui/dialogs";
import { Field, FormGrid, Input, Select } from "@/components/admin/ui/form";
import { TripSeats } from "./TripSeats";
import { RowMenu } from "@/components/admin/bookings/RowMenu";

function TripForm({ trip, onDone }: { trip: Trip | null; onDone: () => void }) {
  const { t } = useAdminT();
  const T = t.trips;
  const { data: routes } = useRoutesAll();
  const { data: vehicles } = useVehicles();
  const schema = z.object({
    routeId: z.string().min(1, t.common.required),
    vehicleId: z.string().min(1, t.common.required),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t.common.required),
    time: z.string().regex(/^\d{2}:\d{2}$/, t.common.required),
    fare: z.union([z.literal(""), z.string().regex(/^\d+$/, "> 0")]),
  });
  type Values = z.infer<typeof schema>;
  const { register, handleSubmit, watch, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: trip
      ? { routeId: trip.route.id, vehicleId: trip.vehicle.id, date: nepalYmd(new Date(trip.departureAt)), time: nepalHm(trip.departureAt), fare: String(trip.fare) }
      : { routeId: "", vehicleId: "", date: nepalToday(), time: "06:00", fare: "" },
  });
  const route = routes?.find((r) => r.id === watch("routeId"));
  const date = watch("date");
  const time = watch("time");
  const arrival =
    route && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time)
      ? new Date(new Date(`${date}T${time}:00+05:45`).getTime() + route.durationMinutes * 60000).toISOString()
      : null;

  const save = useAdminMutation(
    (v: Values) => {
      const departureAt = `${v.date}T${v.time}:00+05:45`;
      const fare = v.fare ? Number(v.fare) : undefined;
      return trip
        ? api.updateTrip({ id: trip.id, vehicleId: v.vehicleId, departureAt, ...(fare && { fare }) })
        : api.createTrip({ routeId: v.routeId, vehicleId: v.vehicleId, departureAt, fare });
    },
    { success: t.common.saved, invalidate: [["admin", "trips"]], onSuccess: onDone },
  );

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
      <FormGrid>
        <Field label={T.route} htmlFor="t-route" error={errors.routeId?.message} className="sm:col-span-2">
          <Select id="t-route" disabled={!!trip} aria-invalid={!!errors.routeId} {...register("routeId")}>
            <option value="">—</option>
            {routes?.filter((r) => r.isActive || r.id === trip?.route.id).map((r) => (
              <option key={r.id} value={r.id}>{routeLabel(r)} · {formatRs(r.baseFare)}</option>
            ))}
          </Select>
        </Field>
        <Field label={T.vehicle} htmlFor="t-vehicle" error={errors.vehicleId?.message} className="sm:col-span-2">
          <Select id="t-vehicle" aria-invalid={!!errors.vehicleId} {...register("vehicleId")}>
            <option value="">—</option>
            {vehicles?.filter((v) => v.isActive || v.id === trip?.vehicle.id).map((v) => (
              <option key={v.id} value={v.id}>{v.plateNumber} · {v.type} · {v.seatCapacity} {t.dashboard.seats}{v.isAC ? " · AC" : ""}</option>
            ))}
          </Select>
        </Field>
        <Field label={T.date} htmlFor="t-date" error={errors.date?.message}>
          <Input id="t-date" type="date" aria-invalid={!!errors.date} {...register("date")} />
        </Field>
        <Field label={T.time} htmlFor="t-time" error={errors.time?.message} hint={T.nepalTime}>
          <Input id="t-time" type="time" aria-invalid={!!errors.time} {...register("time")} />
        </Field>
        <Field label={T.fare} htmlFor="t-fare" error={errors.fare?.message} hint={route ? T.fareHint(route.baseFare) : undefined} optional={t.common.optional}>
          <Input id="t-fare" inputMode="numeric" aria-invalid={!!errors.fare} {...register("fare")} />
        </Field>
        <Field label={T.arrival} htmlFor="t-arr">
          <Input id="t-arr" readOnly value={arrival ? `${fmtDate(arrival)}, ${fmtTime(arrival)}` : "—"} className="bg-canvas" />
        </Field>
      </FormGrid>
      <div className="mt-5 flex justify-end gap-2 border-t border-stroke pt-4">
        <Button variant="secondary" onClick={onDone}>{t.common.cancel}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t.common.saving : trip ? t.common.save : T.add}</Button>
      </div>
    </form>
  );
}

const KEYS = ["scope", "date", "routeId", "status"] as const;

export function TripsPage() {
  const { t } = useAdminT();
  const T = t.trips;
  const router = useRouter();
  const [url, setUrl] = useUrlState(KEYS);
  const scope = (url.scope || "upcoming") as "upcoming" | "past";
  const { data: routes } = useRoutesAll();
  const { data, isLoading, error, refetch, isFetching } = useTrips({
    scope,
    date: url.date || undefined,
    routeId: url.routeId || undefined,
    status: url.status || undefined,
  });
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [seatsOf, setSeatsOf] = useState<Trip | null>(null);
  const [editing, setEditing] = useState<Trip | "new" | null>(null);
  const [cancelling, setCancelling] = useState<Trip | null>(null);

  const setStatus = useAdminMutation((v: { id: string; status: TripStatus }) => api.updateTrip(v), {
    success: t.common.saved,
    invalidate: [["admin", "trips"]],
    onSuccess: () => setCancelling(null),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={T.title} description={T.subtitle} actions={<Button onClick={() => setEditing("new")}><Plus /> {T.add}</Button>} />
      <Card>
        <FilterBar>
          <Segmented
            label={T.title}
            value={scope}
            onChange={(v) => setUrl({ scope: v === "upcoming" ? "" : v })}
            options={[{ value: "upcoming", label: T.upcoming }, { value: "past", label: T.past }]}
          />
          <FilterControl label={t.common.date} htmlFor="tf-date">
            <Input id="tf-date" type="date" value={url.date} onChange={(e) => setUrl({ date: e.target.value })} className="w-[160px]" />
          </FilterControl>
          <FilterControl label={T.route} htmlFor="tf-route">
            <Select id="tf-route" value={url.routeId} onChange={(e) => setUrl({ routeId: e.target.value })} className="w-[190px]">
              <option value="">{t.bookings.allRoutes}</option>
              {routes?.map((r) => <option key={r.id} value={r.id}>{routeLabel(r)}</option>)}
            </Select>
          </FilterControl>
          <FilterControl label={t.common.status} htmlFor="tf-status">
            <Select id="tf-status" value={url.status} onChange={(e) => setUrl({ status: e.target.value })} className="w-[150px]">
              <option value="">{t.common.all}</option>
              {(["SCHEDULED", "DEPARTED", "COMPLETED", "CANCELLED"] as const).map((s) => <option key={s} value={s}>{t.status[s]}</option>)}
            </Select>
          </FilterControl>
          {(url.date || url.routeId || url.status) && (
            <Button variant="ghost" onClick={() => setUrl({ date: "", routeId: "", status: "" })}>{t.common.clear}</Button>
          )}
        </FilterBar>
        {isLoading ? (
          <TableSkeleton cols={6} />
        ) : error ? (
          <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
        ) : !data?.length ? (
          <EmptyState icon={CalendarClock} title={t.common.emptyTitle} description={T.empty} action={<Button onClick={() => setEditing("new")}><Plus /> {T.add}</Button>} />
        ) : (
          <div className={isFetching ? "opacity-70 transition-opacity" : undefined}>
            <DataTable minWidth={980}>
              <THead>
                <Th>{T.departure}</Th>
                <Th>{T.route}</Th>
                <Th>{T.vehicle}</Th>
                <Th>{T.arrival}</Th>
                <Th>{T.seats}</Th>
                <Th align="right">{T.fare.split(" (")[0]}</Th>
                <Th>{t.common.status}</Th>
                <Th><span className="sr-only">{t.common.actions}</span></Th>
              </THead>
              <TBody>
                {data.map((trip) => {
                  const arrival = new Date(new Date(trip.departureAt).getTime() + trip.route.durationMinutes * 60000).toISOString();
                  const pct = Math.round((trip.bookedCount / trip.vehicle.seatCapacity) * 100);
                  const open = trip.status === "SCHEDULED" || trip.status === "DEPARTED";
                  return (
                    <Tr key={trip.id}>
                      <Td>
                        <div className="font-semibold text-ink-1">{fmtTime(trip.departureAt)}</div>
                        <div className="text-xs text-ink-3">{fmtDate(trip.departureAt)}</div>
                      </Td>
                      <Td className="text-ink-1">{routeLabel(trip.route)}</Td>
                      <Td>
                        <div className="whitespace-nowrap text-ink-1">{trip.vehicle.plateNumber}</div>
                        <div className="text-xs text-ink-3">{trip.vehicle.type}{trip.vehicle.isAC ? " · AC" : ""}</div>
                      </Td>
                      <Td>
                        <div>{fmtTime(arrival)}</div>
                        <div className="text-xs text-ink-3">{fmtDate(arrival)}</div>
                      </Td>
                      <Td>
                        <div className="flex min-w-32 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stroke-soft">
                            <div className="h-full rounded-full bg-brand-mid" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-semibold text-ink-2 tabular-nums">{trip.bookedCount}/{trip.vehicle.seatCapacity}</span>
                        </div>
                        <div className="text-xs text-ink-3">{trip.availableSeats} {t.dashboard.available.toLowerCase()}</div>
                      </Td>
                      <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(trip.fare)}</Td>
                      <Td><StatusBadge status={trip.status} label={t.status[trip.status]} /></Td>
                      <Td align="right">
                        <RowMenu
                          label={`${t.common.actions} ${routeLabel(trip.route)}`}
                          actions={[
                            { label: T.bookSeat, icon: Ticket, onClick: () => setBookingId(trip.id), hidden: trip.status !== "SCHEDULED" || !trip.availableSeats || new Date(trip.departureAt) <= new Date() },
                            { label: T.manageSeats, icon: Armchair, onClick: () => setSeatsOf(trip), hidden: trip.status !== "SCHEDULED" },
                            { label: t.common.edit, icon: Pencil, onClick: () => setEditing(trip), hidden: !open },
                            {
                              label: t.nav.bookings,
                              icon: Ticket,
                              onClick: () => router.push(`/admin/bookings?routeId=${trip.route.id}&date=${nepalYmd(new Date(trip.departureAt))}`),
                            },
                            { label: t.status.DEPARTED, icon: Send, onClick: () => setStatus.mutate({ id: trip.id, status: "DEPARTED" }), hidden: trip.status !== "SCHEDULED" },
                            { label: t.status.COMPLETED, icon: CheckCheck, onClick: () => setStatus.mutate({ id: trip.id, status: "COMPLETED" }), hidden: !open },
                            { label: T.cancelTrip, icon: Ban, onClick: () => setCancelling(trip), danger: true, hidden: !open },
                          ]}
                        />
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </DataTable>
          </div>
        )}
      </Card>

      <Modal open={!!bookingId} onOpenChange={(o) => !o && setBookingId(null)} title={T.bookSeat} size="xl">
        {bookingId && <BookingForm key={bookingId} tripId={bookingId} />}
      </Modal>
      <Modal open={!!seatsOf} onOpenChange={(o) => !o && setSeatsOf(null)} title={T.manageSeats}
        description={seatsOf ? `${routeLabel(seatsOf.route)} · ${seatsOf.vehicle.plateNumber}` : undefined} size="lg">
        {seatsOf && <TripSeats key={seatsOf.id} tripId={seatsOf.id} />}
      </Modal>
      <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? T.add : T.editTitle} size="lg">
        {editing && <TripForm key={editing === "new" ? "new" : editing.id} trip={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={`${T.cancelTrip}: ${cancelling ? routeLabel(cancelling.route) : ""}`}
        description={cancelling ? `${fmtDate(cancelling.departureAt)}, ${fmtTime(cancelling.departureAt)} · ${cancelling.bookedCount} ${t.dashboard.seats}. ${T.cancelTripBody}` : undefined}
        confirmLabel={T.cancelTrip}
        cancelLabel={t.common.close}
        pending={setStatus.isPending}
        onConfirm={() => cancelling && setStatus.mutate({ id: cancelling.id, status: "CANCELLED" })}
      />
    </div>
  );
}
