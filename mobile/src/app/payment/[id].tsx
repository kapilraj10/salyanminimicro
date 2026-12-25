import { useEffect, useState } from "react";
import { AppState, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { errorMessage } from "@/lib/api";
import { checkPayment, openKhalti, type PaymentState } from "@/lib/payments";
import { formatDateTime, placeLabel, rs } from "@/lib/format";
import { Button, Card, EmptyState, ErrorBanner, Loading, Row, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors } from "@/theme";

const STATES: Record<PaymentState, { title: string; text: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  PAID: { title: "Payment successful", text: "Your booking is confirmed.", icon: "checkmark-circle", color: colors.success },
  WAITING: { title: "Payment not finished", text: "Your seats are held for you. Finish the payment on Khalti to confirm them.", icon: "time-outline", color: colors.primary },
  PROCESSING: { title: "Payment in progress", text: "Khalti is still processing your payment. Your seats are held. Do not pay again.", icon: "time-outline", color: colors.primary },
  REVIEW: { title: "Payment received, seats need attention", text: "We received your payment but could not confirm these seats. Our staff will contact you about another seat or a refund.", icon: "alert-circle", color: colors.danger },
  FAILED: { title: "Payment failed", text: "The payment did not go through and the seats were released.", icon: "close-circle", color: colors.danger },
  CANCELED: { title: "Payment cancelled", text: "The payment was cancelled and the seats were released.", icon: "close-circle", color: colors.danger },
  EXPIRED: { title: "Payment time expired", text: "The payment was not finished in time and the seats were released.", icon: "close-circle", color: colors.danger },
  REFUNDED: { title: "Payment refunded", text: "This payment was refunded and the booking is closed.", icon: "refresh-circle", color: colors.subtle },
};
const POLL_MS = 5000;
const MAX_POLLS = 60;

/**
 * Follows one Khalti payment. Reached after starting a payment, from the
 * "Open Salyan Mini Micro App" button on the website (salyanminimicro://payment/<booking>)
 * and from My tickets, so nothing is lost if the app was closed meanwhile.
 */
export default function PaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  if (!user) {
    return (
      <View style={ui.screen}>
        <EmptyState
          icon="lock-closed-outline"
          title="Log in to see your booking"
          message="Your payment is safe. Log in with the account you booked with."
          action={<Button title="Log in" icon="log-in-outline" onPress={() => router.push("/login")} style={{ alignSelf: "stretch" }} />}
        />
      </View>
    );
  }
  return <PaymentStatus key={id} id={id} />;
}

function PaymentStatus({ id }: { id: string }) {
  const qc = useQueryClient();
  const [openError, setOpenError] = useState(false);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["payment", id],
    queryFn: () => checkPayment(id),
    staleTime: 0,
    refetchInterval: ({ state }) => {
      const open = state.data?.state === "WAITING" || state.data?.state === "PROCESSING";
      return open && state.dataUpdateCount < MAX_POLLS ? POLL_MS : false;
    },
  });

  // Coming back from the browser: ask the server straight away.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void refetch();
    });
    return () => sub.remove();
  }, [refetch]);

  const state = data?.state;
  const tripId = data?.tripId;
  useEffect(() => {
    if (!state) return;
    void qc.invalidateQueries({ queryKey: ["my-bookings"] });
    void qc.invalidateQueries({ queryKey: ["booking", id] });
    void qc.invalidateQueries({ queryKey: ["trip", tripId] });
    void qc.invalidateQueries({ queryKey: ["search"] });
    if (state === "PAID") router.replace({ pathname: "/ticket/[id]", params: { id, fresh: "1" } });
  }, [state, tripId, id, qc]);

  if (!data) {
    if (!error) return <Loading label="Checking your payment…" />;
    return (
      <View style={[ui.screen, ui.content]}>
        <ErrorBanner message={errorMessage(error)} />
        <Text style={ui.muted}>If you have already paid, do not pay again. Your payment is safe and will be checked automatically.</Text>
        <Button title="Check again" loading={isFetching} onPress={() => void refetch()} />
        <Button title="My tickets" variant="ghost" onPress={() => router.navigate("/tickets")} />
      </View>
    );
  }

  const look = STATES[data.state];
  const open = data.state === "WAITING" || data.state === "PROCESSING";
  const over = data.state === "FAILED" || data.state === "CANCELED" || data.state === "EXPIRED";

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <View style={{ alignItems: "center", gap: 8 }} accessibilityLiveRegion="polite">
        <Ionicons name={look.icon} size={64} color={look.color} />
        <Text style={[ui.h1, { textAlign: "center" }]}>{look.title}</Text>
        <Text style={[ui.muted, { textAlign: "center" }]}>{look.text}</Text>
      </View>
      <Card>
        <Text style={ui.h2}>
          {placeLabel(data.trip.origin, true)} → {placeLabel(data.trip.destination, true)}
        </Text>
        <Row label="Departure" value={formatDateTime(data.trip.departureAt)} />
        <Row label={data.seats.length === 1 ? "Seat" : "Seats"} value={data.seats.join(", ")} />
        <Row label="Method" value="Khalti" />
        <Row label="Total" value={rs(data.amount)} strong />
      </Card>
      {data.verified === false && <ErrorBanner message="We could not reach Khalti just now. If you have paid, do not pay again. We will keep checking." />}
      {openError && <ErrorBanner message="The browser could not be opened. Please try again." />}
      {data.paymentUrl && (
        <Button
          title={`Pay ${rs(data.amount)} with Khalti`}
          variant="cta"
          icon="open-outline"
          onPress={() => {
            setOpenError(false);
            openKhalti(data.paymentUrl!).catch(() => setOpenError(true));
          }}
        />
      )}
      {over && <Button title="Book again" onPress={() => router.replace({ pathname: "/book/[id]", params: { id: data.tripId } })} />}
      {open && <Button title="I have paid, check now" variant="outline" loading={isFetching} onPress={() => void refetch()} />}
      <Button title="My tickets" variant="ghost" onPress={() => router.navigate("/tickets")} />
    </ScrollView>
  );
}
