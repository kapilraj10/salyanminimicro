"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { errorMessage, get, post, SOCKET_URL, type Booking, type Trip } from "@/lib/api";
import { placeLabel } from "@/lib/places";
import { localizeDigits } from "@/lib/format";
import { formatDateTime } from "@/lib/datetime";
import { SeatMap } from "@/components/shared/SeatMap";
import { bookingButton, ctaButton, Field, FormError, Panel, fieldClass } from "@/components/shared/form";

const MAX_SEATS = 6;

export function BookTrip() {
  const tripId = useSearchParams().get("trip") ?? "";
  return <BookingForm key={tripId} tripId={tripId} />;
}

export function BookingForm({ tripId }: { tripId: string }) {
  const { t, language } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);
  const queryClient = useQueryClient();
  const n = (v: string | number) => localizeDigits(v, language);

  const [choices, setSelected] = useState<number[]>([]);
  // null = untouched, so the logged-in account's details show by default.
  const [nameInput, setName] = useState<string | null>(null);
  const [phoneInput, setPhone] = useState<string | null>(null);
  const staff = user?.role === "ADMIN" || user?.role === "COUNTER_STAFF";
  const name = nameInput ?? (staff ? "" : user?.name ?? "");
  const phone = phoneInput ?? (staff ? "" : user?.phone ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: trip, isLoading, error } = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => get<Trip>(`/trips/${tripId}`),
    enabled: !!tripId,
    refetchInterval: 30000,
  });

  // Reconcile after a conflict, reconnect or missed socket event, too.
  const selected = choices.filter(id => trip && id <= trip.vehicle.seatCapacity && !trip.bookedSeats?.includes(id));
  if (selected.length !== choices.length) setSelected(selected);

  // Live seat updates from other customers.
  useEffect(() => {
    if (!tripId) return;
    const socket = io(SOCKET_URL, { transports: ["websocket"] });
    socket.on("connect", () => {
      socket.emit("trip:join", tripId);
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
    });
    socket.on("seats:updated", ({ bookedSeats }: { bookedSeats: number[] }) => {
      queryClient.setQueryData<Trip>(["trip", tripId], (old) =>
        old ? { ...old, bookedSeats, availableSeats: old.vehicle.seatCapacity - bookedSeats.length } : old,
      );
      setSelected((sel) => sel.filter((s) => !bookedSeats.includes(s)));
    });
    return () => {
      socket.disconnect();
    };
  }, [tripId, queryClient]);

  const book = useMutation({
    mutationFn: () => post<Booking>("/bookings", { tripId, seatNumbers: selected, passengerName: name, passengerPhone: phone }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["search"] });
      if (staff) void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: ["trip", tripId] }),
  });

  const toggle = (seat: number) => {
    if (book.isPending || trip?.bookedSeats?.includes(seat)) return;
    setFormError(null);
    if (selected.includes(seat)) return setSelected(selected.filter(s => s !== seat));
    if (selected.length >= MAX_SEATS) return setFormError(t.booking.maxSeats);
    setSelected([...selected, seat].sort((a, b) => a - b));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (book.isPending) return;
    if (!selected.length) return setFormError(t.booking.pickSeat);
    setFormError(null);
    book.mutate();
  };

  if (!tripId) return <FormError message="No trip selected." />;
  if (isLoading) return <p className="text-subtle">{t.common.loading}</p>;
  if (error || !trip) return <FormError message={errorMessage(error, t.common.error)} />;

  if (book.data) {
    return (
      <Panel className="mx-auto flex max-w-[520px] flex-col items-center gap-3 text-center">
        <CheckCircle2 className="size-14 text-primary" aria-hidden="true" />
        <h1 className="m-0 text-2xl font-extrabold text-heading">{t.booking.success}</h1>
        <p className="m-0 text-subtle">{t.tickets.code}</p>
        <p className="m-0 font-mono text-3xl font-extrabold tracking-wider text-primary">{book.data.ticketCode}</p>
        <p className="m-0 text-body">
          {t.booking.seats}: {book.data.seats.map((s) => n(s.seatNumber)).join(", ")} · {t.common.rs} {n(book.data.totalAmount)}
        </p>
        {user?.role === "ADMIN" && <Link href={`/admin/bookings/print?id=${book.data.id}`} className={ctaButton}>{t.booking.print}</Link>}
        <Link href="/my-tickets" className={ctaButton}>{t.booking.viewTicket}</Link>
      </Panel>
    );
  }

  const total = selected.length * trip.fare;
  const loginHref = `/login?next=${encodeURIComponent(`/book?trip=${tripId}`)}`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="m-0 flex flex-wrap items-center gap-2 text-2xl font-extrabold text-heading sm:text-3xl">
          {placeLabel(trip.route.origin, t, true)} <ArrowRight className="size-6 text-primary" aria-hidden="true" />{" "}
          {placeLabel(trip.route.destination, t, true)}
        </h1>
        <p className="mt-1 mb-0 text-subtle">
          {formatDateTime(trip.departureAt)} · {trip.vehicle.type} · {trip.vehicle.plateNumber}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Panel>
          <h2 className="mt-0 mb-4 text-lg font-bold text-heading">{t.booking.title}</h2>
          <SeatMap capacity={trip.vehicle.seatCapacity} booked={trip.bookedSeats ?? []} selected={selected} onToggle={toggle} />
        </Panel>

        <Panel className="h-fit">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <h2 className="m-0 text-lg font-bold text-heading">{t.booking.passenger}</h2>
            <Field label={t.auth.name} htmlFor="pname">
              <input id="pname" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} className={fieldClass} />
            </Field>
            <Field label={t.auth.phone} htmlFor="pphone">
              <input id="pphone" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} required pattern="9\d{9}" className={fieldClass} />
            </Field>
            <div className="flex flex-col gap-1 border-t border-line-soft pt-3 text-body">
              <div className="flex justify-between">
                <span>{t.booking.seats}</span>
                <span className="font-semibold">{selected.length ? selected.map(n).join(", ") : "—"}</span>
              </div>
              <div className="flex justify-between text-lg">
                <span>{t.booking.total}</span>
                <span className="font-extrabold text-primary">{t.common.rs} {n(total)}</span>
              </div>
            </div>
            <FormError message={formError ?? (book.error ? errorMessage(book.error, t.common.error) : null)} />
            {hydrated && !user ? (
              <Link href={loginHref} className={ctaButton}>{t.booking.loginToBook}</Link>
            ) : (
              <button type="submit" disabled={book.isPending || !hydrated} className={bookingButton}>
                {book.isPending ? t.common.loading : t.booking.confirm}
              </button>
            )}
          </form>
        </Panel>
      </div>
    </div>
  );
}
