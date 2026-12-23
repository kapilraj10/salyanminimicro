import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { errorMessage, get, post, SOCKET_URL, type Booking, type Trip } from "@/lib/api";
import { formatDateTime, isValidPhone, placeLabel, rs } from "@/lib/format";
import { SeatMap } from "@/components/SeatMap";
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

  // Live seat updates while other people book.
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

  const toggle = (seat: number) => {
    if (book.isPending || trip?.bookedSeats?.includes(seat)) return;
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
    book.mutate();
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

        <Card style={{ alignItems: "center" }}>
          <SeatMap capacity={trip.vehicle.seatCapacity} booked={trip.bookedSeats ?? []} selected={selected} onToggle={toggle} />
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
        <Row label={selected.length ? `Seats ${selected.join(", ")}` : "No seats selected"} value={rs(total)} strong />
        <ErrorBanner message={formError ?? (book.error ? errorMessage(book.error) : null)} />
        {user ? (
          <Button
            title={selected.length ? `Confirm ${selected.length} seat${selected.length > 1 ? "s" : ""}` : "Confirm booking"}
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
