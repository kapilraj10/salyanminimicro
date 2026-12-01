import { Alert, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "react-native-qrcode-svg";
import Ionicons from "@expo/vector-icons/Ionicons";
import { errorMessage, get, post, type Booking } from "@/lib/api";
import { formatDateTime, formatPhone, placeLabel, rs } from "@/lib/format";
import { bookingStatus } from "@/lib/booking";
import { Badge, Button, Card, ErrorBanner, Loading, Row, styles as ui } from "@/components/ui";
import { colors, fonts, radius, space } from "@/theme";

export default function TicketScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const qc = useQueryClient();
  const { data: b, isLoading, error } = useQuery({ queryKey: ["booking", id], queryFn: () => get<Booking>(`/bookings/${id}`) });

  const cancel = useMutation({
    mutationFn: () => post<Booking>(`/bookings/${id}/cancel`),
    onSuccess: (updated) => {
      qc.setQueryData(["booking", id], updated);
      void qc.invalidateQueries({ queryKey: ["my-bookings"] });
    },
  });

  if (isLoading) return <Loading />;
  if (error || !b) {
    return (
      <View style={[ui.screen, ui.content]}>
        <ErrorBanner message={errorMessage(error, "Ticket not found")} />
      </View>
    );
  }

  const status = bookingStatus(b);
  const confirmCancel = () =>
    Alert.alert("Cancel this booking?", "Your seats will be released for other passengers.", [
      { text: "Keep booking", style: "cancel" },
      { text: "Cancel booking", style: "destructive", onPress: () => cancel.mutate() },
    ]);

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      {fresh === "1" && status.key === "upcoming" && (
        <View style={styles.success}>
          <Ionicons name="checkmark-circle" size={28} color={colors.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.successTitle}>Booking confirmed!</Text>
            <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16 }}>Show this QR code to the conductor when boarding.</Text>
          </View>
        </View>
      )}

      <Card style={[styles.ticket, status.key === "cancelled" && { opacity: 0.6 }]}>
        <View style={{ alignItems: "center", gap: space.sm }}>
          <View style={styles.qr}>
            <QRCode value={b.ticketCode} size={190} color={colors.heading} />
          </View>
          <Text style={styles.code} selectable>
            {b.ticketCode}
          </Text>
          <Badge label={status.label} tone={status.tone} />
        </View>

        <View style={styles.dash} />

        <Text style={ui.h2}>
          {placeLabel(b.trip.route.origin, true)} → {placeLabel(b.trip.route.destination, true)}
        </Text>
        <Row label="Departure" value={formatDateTime(b.trip.departureAt)} />
        <Row label="Vehicle" value={`${b.trip.vehicle.type} · ${b.trip.vehicle.plateNumber}`} />
        <Row label="Passenger" value={b.passengerName} />
        <Row label="Mobile" value={formatPhone(b.passengerPhone)} />
        <Row label={b.seats.length === 1 ? "Seat" : "Seats"} value={b.seats.map((s) => s.seatNumber).join(", ") || "—"} />
        <Row label="Payment" value={b.paymentStatus === "PAID" ? "Paid" : b.paymentStatus === "REFUNDED" ? "Refunded" : "Pay at counter / on board"} />
        <Row label="Total" value={rs(b.totalAmount)} strong />
        {b.cancelReason && <Text style={ui.muted}>{b.cancelReason}</Text>}
      </Card>

      {b.trip.vehicle.driverPhone && status.key === "upcoming" && (
        <Button
          title={`Call driver${b.trip.vehicle.driverName ? ` (${b.trip.vehicle.driverName})` : ""}`}
          variant="outline"
          icon="call-outline"
          onPress={() => void Linking.openURL(`tel:${b.trip.vehicle.driverPhone}`)}
        />
      )}

      <ErrorBanner message={cancel.error ? errorMessage(cancel.error) : null} />
      {status.key === "upcoming" && (
        <Button title="Cancel booking" variant="ghost" loading={cancel.isPending} onPress={confirmCancel} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  success: {
    flexDirection: "row",
    gap: space.md,
    alignItems: "center",
    backgroundColor: colors.successBg,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  successTitle: { fontSize: 18, fontFamily: fonts.extraBold, color: colors.success },
  ticket: { gap: space.md },
  qr: { padding: space.md, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  code: { fontFamily: fonts.extraBold, fontSize: 24, letterSpacing: 2, color: colors.primary },
  dash: { borderBottomWidth: 2, borderStyle: "dashed", borderColor: colors.line, marginVertical: space.xs },
});
