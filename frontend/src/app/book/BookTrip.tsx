"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  JourneyHeader,
  TripList,
  TripNotice,
  searchUrl,
} from "@/components/booking/Trips";
import { CashConfirmation } from "@/components/booking/CashConfirmation";
import { Call } from "@/components/shared/TravelShell";
import { useRouteLabels } from "@/components/home/use-routes";
import { shortTravelDate } from "@/lib/travel-date";
import type { PaymentOptions } from "@/lib/payments";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import {
  get,
  post,
  SOCKET_URL,
  type Booking,
  type SeatUpdate,
  type Trip,
} from "@/lib/api";
import { placeLabel } from "@/lib/places";
import { localizeDigits } from "@/lib/format";
import { formatTime } from "@/lib/datetime";
import { labelsFor, stillFree } from "@/lib/seats";
import { SeatMap } from "@/components/shared/SeatMap";
import { goToKhalti, startKhalti } from "@/lib/payments";
import { PaymentStep } from "@/components/booking/PaymentStep";
import { Field, FormError, fieldClass } from "@/components/shared/form";

const MAX_SEATS = 6;

// Keep scrollable seats above the actual height of the phone summary, including alerts.
function reserveSummary(panel: HTMLElement | null) {
  const scroll = panel?.closest<HTMLElement>(".journey-scroll");
  if (!panel || !scroll) return;
  const resize = new ResizeObserver(() => {
    scroll.style.setProperty("--summary-height", panel.offsetHeight + "px");
  });
  resize.observe(panel);
  return () => {
    resize.disconnect();
    scroll.style.removeProperty("--summary-height");
  };
}

export function BookTrip() {
  const params = useSearchParams();
  const tripId = params.get("trip") ?? "";
  const seats = params.get("seats") ?? "";
  const initial = [
    ...new Set(
      seats
        .split(",")
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  ].slice(0, MAX_SEATS);
  return (
    <BookingForm key={tripId + ":" + seats} tripId={tripId} initial={initial} />
  );
}

export function BookingForm({
  tripId,
  initial = [],
  trips,
  open,
}: {
  tripId: string;
  initial?: number[];
  trips?: Trip[];
  open?: (id: string) => void;
}) {
  const { duration } = useRouteLabels();
  const { t, language } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);
  const queryClient = useQueryClient();
  const n = (v: string | number) => localizeDigits(v, language);

  const [choices, setSelected] = useState<number[]>(initial);
  const [lost, setLost] = useState<string[]>([]);
  // null = untouched, so the logged-in account's details show by default.
  const [nameInput, setName] = useState<string | null>(null);
  const [phoneInput, setPhone] = useState<string | null>(null);
  const staff = user?.role === "ADMIN" || user?.role === "COUNTER_STAFF";
  const name = nameInput ?? (staff ? "" : (user?.name ?? ""));
  const phone = phoneInput ?? (staff ? "" : (user?.phone ?? ""));
  // Passengers choose a payment method after the seats; staff book across the counter for cash.
  const [paying, setPaying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: trip,
    isLoading,
    error,
    refetch,
    isFetchedAfterMount,
  } = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => get<Trip>(`/trips/${tripId}`),
    enabled: !!tripId,
    refetchInterval: 30000,
    refetchOnMount: "always",
  });

  const { data: options } = useQuery({
    queryKey: ["payment-options"],
    queryFn: () => get<PaymentOptions>("/payments/options"),
    enabled: !staff,
  });
  // Live seat updates from other customers.
  useEffect(() => {
    if (!tripId) return;
    const socket = io(SOCKET_URL, { transports: ["websocket"] });
    socket.on("connect", () => {
      socket.emit("trip:join", tripId);
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
    });
    socket.on("seats:updated", (update: SeatUpdate) => {
      if (update.tripId !== tripId) return;
      const current = queryClient.getQueryData<Trip>(["trip", tripId]);
      // The vehicle layout itself changed: fetch the new seat map.
      if (!current || current.layoutVersion !== update.layoutVersion) {
        void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      } else {
        void queryClient.cancelQueries({ queryKey: ["trip", tripId] });
        queryClient.setQueriesData<Trip[]>({ queryKey: ["search"] }, (rows) =>
          rows?.map((r) =>
            r.id === tripId
              ? { ...r, availableSeats: update.availableSeats }
              : r,
          ),
        );
        queryClient.setQueryData<Trip>(["trip", tripId], (old) =>
          old ? { ...old, ...update } : old,
        );
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [tripId, queryClient]);

  const selected = trip?.seatLayout
    ? stillFree(choices, trip.seatLayout, trip)
    : choices;
  const book = useMutation({
    mutationFn: () =>
      post<Booking>("/bookings", {
        tripId,
        seatNumbers: selected,
        passengerName: name,
        passengerPhone: phone,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["search"] });
      if (staff) void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] }),
  });

  const khalti = useMutation({
    mutationFn: async () => {
      const checkout = await startKhalti({
        tripId,
        seatNumbers: selected,
        passengerName: name.trim(),
        passengerPhone: phone.trim(),
      });
      goToKhalti(checkout.paymentUrl!);
    },
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] }),
  });
  // Stays busy after success: the browser is on its way to Khalti.
  const leaving = khalti.isPending || khalti.isSuccess;

  // Coming back with the browser's Back button can restore this page exactly as it was left.
  const resetKhalti = khalti.reset;
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      resetKhalti();
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [resetKhalti, queryClient, tripId]);

  const toggle = (seat: number) => {
    if (book.isPending || leaving) return;
    setLost([]);
    if (book.error) book.reset();
    if (khalti.error) khalti.reset();
    setFormError(null);
    if (selected.includes(seat))
      return setSelected(selected.filter((s) => s !== seat));
    if (selected.length >= MAX_SEATS) return setFormError(t.booking.maxSeats);
    setSelected([...selected, seat].sort((a, b) => a - b));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (error || book.isPending || !user || !hydrated || trip?.status !== "SCHEDULED")
      return;
    if (!selected.length) return setFormError(t.booking.pickSeat);
    setFormError(null);
    if (staff) return book.mutate();
    khalti.reset();
    book.reset();
    setPaying(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const wrap = (content: React.ReactNode) =>
    open ? (
      <>{content}</>
    ) : (
      <div className="travel-width trip-body">{content}</div>
    );
  if (!tripId)
    return wrap(
      <TripNotice>
        {t.results.noTrip}
        <Link href="/#search">{t.search.label}</Link>
      </TripNotice>,
    );
  if (book.data)
    return wrap(
      <CashConfirmation
        booking={book.data}
        onRetry={() => {
          book.reset();
          setPaying(false);
          setSelected([]);
          void refetch();
        }}
      />,
    );
  if (isLoading || (!error && initial.length > 0 && !isFetchedAfterMount))
    return wrap(<TripNotice>{t.common.loading}</TripNotice>);
  if (!trip?.seatLayout || (error && initial.length && !isFetchedAfterMount))
    return wrap(<TripNotice retry={refetch}>{t.common.error}</TripNotice>);
  if (trip.status !== "SCHEDULED")
    return wrap(
      <TripNotice>
        {t.results.none}
        <Link href="/#search">{t.results.change}</Link>
        <Call />
      </TripNotice>,
    );
  const layout = trip.seatLayout;
  // The server broadcasts our own booking before it returns the POST response.
  // Reconcile only outside that window and never submit a reduced selection silently.
  if (!book.isPending && !leaving && choices.length !== selected.length) {
    setLost(
      labelsFor(
        choices.filter((id) => !selected.includes(id)),
        layout,
      ),
    );
    setSelected(selected);
    setPaying(false);
  }
  // Keep checkout stable while the server responds to our own booking.
  if (user && paying && (selected.length > 0 || leaving || book.isPending)) {
    const failed = khalti.error ?? book.error;
    return wrap(
      <PaymentStep
        trip={trip}
        seats={labelsFor(choices, layout)}
        name={name}
        phone={phone}
        pending={leaving || book.isPending}
        error={failed ? t.common.error : null}
        onBack={() => setPaying(false)}
        onPay={(method) => {
          khalti.reset();
          book.reset();
          if (method === "KHALTI") khalti.mutate();
          else book.mutate();
        }}
      />,
    );
  }

  const { origin, destination } = trip.route;
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(trip.departureAt));
  const date = shortTravelDate(day, language);
  const resume =
    "/book?" + new URLSearchParams({ trip: tripId, seats: selected.join(",") });
  const loginHref = "/login?next=" + encodeURIComponent(resume);
  const methods = staff
    ? [t.checkout.cash]
    : [
        options?.khalti && t.checkout.khalti,
        options?.cash && t.checkout.cash,
      ].filter(Boolean);
  const disabled = !selected.length || book.isPending || !hydrated || !!error;
  const message = lost.length
    ? t.results.lost + " · " + n(lost.join(", "))
    : (formError ?? (book.error || khalti.error ? t.common.error : null));
  const content = (
    <form className="seat-grid" onSubmit={submit}>
      <TripList
        trips={trips?.some((row) => row.id === trip.id) ? trips : [trip]}
        active={trip}
        open={book.isPending ? undefined : open}
      >
        <div className="seat-area">
          <SeatMap
            {...trip}
            hideLegend
            layout={layout}
            selected={selected}
            onToggle={toggle}
          />
          <div className="seat-guide">
            <h3>{t.booking.title}</h3>
            <span>
              <i aria-hidden />
              {t.results.free}
            </span>
            <span>
              <i aria-hidden>✓</i>
              {t.results.yours}
            </span>
            <span>
              <i aria-hidden>×</i>
              {t.results.sold}
            </span>
            <p>{t.results.hint}</p>
          </div>
        </div>
        {user && trip.availableSeats > 0 && (
          <fieldset className="seat-passenger" disabled={book.isPending}>
            <legend>{t.booking.passenger}</legend>
            <Field label={t.auth.name} htmlFor="pname">
              <input
                id="pname"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                className={fieldClass}
              />
            </Field>
            <Field label={t.auth.phone} htmlFor="pphone">
              <input
                id="pphone"
                autoComplete="tel"
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                pattern="9\d{9}"
                className={fieldClass}
              />
            </Field>
          </fieldset>
        )}
      </TripList>
      <aside ref={reserveSummary} className="seat-summary">
        <h2>{t.results.summary}</h2>
        <div className="seat-itinerary">
          <strong>
            {placeLabel(origin, t, true)} → {placeLabel(destination, t, true)}
          </strong>
          <p>
            {date.bs} · {date.ad} ·{" "}
            {n(formatTime(trip.departureAt).toUpperCase())}
          </p>
        </div>
        <div className="seat-cost" aria-live="polite">
          <div>
            {t.booking.seats}{" "}
            <b>
              {selected.length
                ? n(labelsFor(selected, layout).join(", "))
                : "—"}
            </b>
          </div>
          <div>
            {t.booking.total}{" "}
            <strong>
              {t.common.rs}{" "}
              {n((selected.length * trip.fare).toLocaleString("en-US"))}
            </strong>
          </div>
        </div>
        <FormError message={message} />
        {error && (
          <div role="alert">
            {t.common.error}{" "}
            <button type="button" onClick={() => refetch()}>
              {t.search.retry}
            </button>
          </div>
        )}
        {trip.availableSeats <= 0 ? (
          <strong>{t.results.soldOut}</strong>
        ) : hydrated && !user ? (
          <Link className="seat-action" href={loginHref}>
            {t.booking.loginToBook}
          </Link>
        ) : (
          <button type="submit" className="seat-action" disabled={disabled}>
            {book.isPending
              ? t.common.loading
              : !selected.length
                ? t.booking.pickSeat
                : staff
                  ? t.booking.confirm
                  : t.checkout.toPayment}
          </button>
        )}
        <div className="seat-support">
          {methods.length > 0 && (
            <p>
              {t.checkout.method} · {methods.join(" / ")}
            </p>
          )}
          <Call />
        </div>
      </aside>
    </form>
  );
  if (open) return content;
  return (
    <>
      <JourneyHeader
        from={origin}
        to={destination}
        date={day}
        duration={duration(trip.route)}
        back={searchUrl(origin, destination, day)}
      />
      {wrap(content)}
    </>
  );
}
