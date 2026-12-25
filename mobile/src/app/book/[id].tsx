import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { errorMessage, get, post, SOCKET_URL, type Booking, type SeatUpdate, type Trip } from "@/lib/api";
import { formatDateTime, isValidPhone, placeLabel, rs } from "@/lib/format";
import { openKhalti, startKhalti } from "@/lib/payments";
import { capacityOf, labelsFor, stillFree } from "@/lib/seats";
import { SeatMap } from "@/components/SeatMap";
import { PaymentReview } from "@/components/PaymentReview";
import { Button, Card, ErrorBanner, Field, Loading, Row, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors, fonts, space } from "@/theme";

const MAX_SEATS = 6;

export default function BookScreen() {
  const { id: tripId } = useLocalSearchParams<{ id: string }>();
  return <BookingForm key={tripId} tripId={tripId} />;
}

function BookingForm({ tripId }: { tripId: string }) {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [choices, setSelected] = useState<number[]>([]);
  // null = untouched, so the logged-in account's details show by default.
  const [nameInput, setName] = useState<string | null>(null);
  const [phoneInput, setPhone] = useState<string | null>(null);
  const staff = user?.role === "ADMIN" || user?.role === "COUNTER_STAFF";
  const name = nameInput ?? (staff ? "" : user?.name ?? "");
  const phone = phoneInput ?? (staff ? "" : user?.phone ?? "");
  // Passengers choose a payment method after the seats; staff book across the counter for cash.
  const [paying, setPaying] = useState(false);
  const backToSeats = useCallback(() => setPaying(false), []);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: trip, isLoading, error } = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => get<Trip>(`/trips/${tripId}`),
    enabled: !!tripId,
    refetchInterval: 30000,
  });

  // Reconcile after a conflict, reconnect or missed socket event, too.
  const selected = trip?.seatLayout ? stillFree(choices, trip.seatLayout, trip) : choices;
  if (selected.length !== choices.length) setSelected(selected);

  // Live seat updates while other people book.
  useEffect(() => {
    if (!tripId) return;
    const socket = io(SOCKET_URL, { transports: ["websocket"] });
    socket.on("connect", () => {
      socket.emit("trip:join", tripId);
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
    });
    socket.on("seats:updated", (update: SeatUpdate) => {
      const current = queryClient.getQueryData<Trip>(["trip", tripId]);
      // The vehicle layout itself changed: fetch the new seat map.
      if (current && current.layoutVersion !== update.layoutVersion) {
        void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      } else {
        queryClient.setQueryData<Trip>(["trip", tripId], (old) => (old ? { ...old, ...update } : old));
      }
    });
    return () => {
      socket.emit("trip:leave", tripId);
      socket.disconnect();
    };
  }, [tripId, queryClient]);

  const book = useMutation({
    mutationFn: () =>
      post<Booking>("/bookings", { tripId, seatNumbers: selected, passengerName: name.trim(), passengerPhone: phone.trim() }),
    onSuccess: (booking) => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["search"] });
      router.replace({ pathname: "/ticket/[id]", params: { id: booking.id, fresh: "1" } });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: ["trip", tripId] }),
  });

  const khalti = useMutation({
    mutationFn: () => startKhalti({ tripId, seatNumbers: selected, passengerName: name.trim(), passengerPhone: phone.trim() }),
    onSuccess: (checkout) => {
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      queryClient.setQueryData(["payment", checkout.bookingId], checkout);
      // The payment screen is underneath when the passenger returns, and has its own button if the browser does not open.
      router.replace({ pathname: "/payment/[id]", params: { id: checkout.bookingId } });
      if (checkout.paymentUrl) openKhalti(checkout.paymentUrl).catch(() => undefined);
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: ["trip", tripId] }),
  });

  const toggle = (seat: number) => {
    if (book.isPending) return;
    setFormError(null);
    if (selected.includes(seat)) return setSelected(selected.filter((s) => s !== seat));
    if (selected.length >= MAX_SEATS) return setFormError(`You can book at most ${MAX_SEATS} seats at once.`);
    setSelected([...selected, seat].sort((a, b) => a - b));
  };

  const submit = () => {
    if (book.isPending) return;
    if (!selected.length) return setFormError("Tap a seat to choose it.");
    if (name.trim().length < 2) return setFormError("Enter the passenger's name.");
    if (!isValidPhone(phone)) return setFormError("Enter a valid 10-digit mobile number starting with 9.");
    setFormError(null);
    if (staff) return book.mutate();
    book.reset();
    khalti.reset();
    setPaying(true);
  };

  if (isLoading) return <Loading />;
  if (error || !trip) {
    return (
      <View style={[ui.screen, ui.content]}>
        <ErrorBanner message={errorMessage(error, "Trip not found")} />
      </View>
    );
  }

  const total = selected.length * trip.fare;
  const { seatLayout } = trip;
  const chosen = seatLayout ? labelsFor(selected, seatLayout).join(", ") : "";

  const failed = khalti.error ?? book.error;
  const busy = book.isPending || khalti.isPending || khalti.isSuccess;

  // Falls back to the seat map by itself if the chosen seats were taken meanwhile.
  if (paying && seatLayout && (selected.length > 0 || busy)) {
    return (
      <PaymentReview
        trip={trip}
        seats={labelsFor(selected, seatLayout)}
        name={name.trim()}
        phone={phone}
        pending={busy}
        error={failed ? errorMessage(failed) : null}
        onBack={backToSeats}
        onPay={(method) => {
          book.reset();
          khalti.reset();
          if (method === "KHALTI") khalti.mutate();
          else book.mutate();
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 4 }}>
          <Text style={ui.h1}>
            {placeLabel(trip.route.origin, true)} → {placeLabel(trip.route.destination, true)}
          </Text>
          <Text style={ui.muted}>
            {formatDateTime(trip.departureAt)} · {trip.vehicle.type} · {trip.vehicle.plateNumber}
          </Text>
          <Text style={[ui.muted, { color: colors.success, fontWeight: "700" }]}>
            {rs(trip.fare)} per seat
          </Text>
        </View>

        <Card style={{ paddingHorizontal: space.sm }}>
          {seatLayout && capacityOf(seatLayout) > 0 ? (
            <SeatMap {...trip} layout={seatLayout} selected={selected} onToggle={toggle} />
          ) : (
            <ErrorBanner message="The seat map is not available right now. Please try again later." />
          )}
        </Card>

        {user ? (
          <Card>
            <Text style={ui.h2}>Passenger</Text>
            <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
            <Field
              label="Mobile number"
              value={phone}
              onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              placeholder="98XXXXXXXX"
            />
          </Card>
        ) : (
          <Card style={{ backgroundColor: colors.help, borderColor: colors.helpLine }}>
            <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16 }}>Log in or create a free account to book. Your seats stay selected.</Text>
          </Card>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Row label={selected.length ? `Seats ${chosen}` : "No seats selected"} value={rs(total)} strong />
        <ErrorBanner message={formError ?? (failed ? errorMessage(failed) : null)} />
        {user ? (
          <Button
            title={staff ? "Confirm booking" : "Continue to payment"}
            variant="cta"
            loading={book.isPending}
            onPress={submit}
          />
        ) : (
          <Button
            title="Log in to book"
            variant="primary"
            icon="log-in-outline"
            onPress={() => router.push("/login")}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  footer: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
});
