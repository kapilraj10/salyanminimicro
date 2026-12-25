import { useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { errorMessage, get, type Trip } from "@/lib/api";
import type { PaymentOptions } from "@/lib/payments";
import { formatDateTime, formatPhone, placeLabel, rs } from "@/lib/format";
import { Button, Card, ErrorBanner, Row, styles as ui } from "@/components/ui";
import { colors, fonts, radius, space } from "@/theme";

export type Method = "CASH" | "KHALTI";

/** Last step of a passenger's booking: check the details and choose one of the two payment methods. */
export function PaymentReview({
  trip,
  seats,
  name,
  phone,
  pending,
  error,
  onBack,
  onPay,
}: {
  trip: Trip;
  seats: string[];
  name: string;
  phone: string;
  pending: boolean;
  error: string | null;
  onBack: () => void;
  onPay: (method: Method) => void;
}) {
  const insets = useSafeAreaInsets();
  const { data: options, error: optionsError, refetch } = useQuery({
    queryKey: ["payment-options"],
    queryFn: () => get<PaymentOptions>("/payments/options"),
    staleTime: 0,
  });
  const [choice, setChoice] = useState<Method | null>(null);

  // Android back returns to the seats instead of leaving the booking.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!pending) onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack, pending]);

  const methods = [
    { id: "KHALTI" as const, title: "Online Payment — Khalti", text: "Pay now from your Khalti wallet or bank.", icon: "phone-portrait-outline" as const, enabled: options?.khalti },
    { id: "CASH" as const, title: "Cash Payment", text: "Book now and pay in cash at the counter.", icon: "cash-outline" as const, enabled: options?.cash },
  ];
  const method = methods.find((m) => m.id === choice && m.enabled)?.id ?? methods.find((m) => m.enabled)?.id ?? null;
  const total = trip.fare * seats.length;
  const hold = options?.cashHoldMinutes ?? 0;

  return (
    <View style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content}>
        <Text style={ui.h1}>Review and pay</Text>
        <Card>
          <Text style={ui.h2}>
            {placeLabel(trip.route.origin, true)} → {placeLabel(trip.route.destination, true)}
          </Text>
          <Row label="Departure" value={formatDateTime(trip.departureAt)} />
          <Row label="Vehicle" value={trip.vehicle.plateNumber} />
          <Row label={seats.length === 1 ? "Seat" : "Seats"} value={seats.join(", ")} />
          <Row label="Passenger" value={name} />
          <Row label="Mobile" value={formatPhone(phone)} />
          <Row label="Price per seat" value={rs(trip.fare)} />
          <View style={styles.line} />
          <Row label="Total" value={rs(total)} strong />
        </Card>

        <Text style={ui.h2}>How would you like to pay?</Text>
        <View accessibilityRole="radiogroup" style={{ gap: space.md }}>
          {methods.map((m) => {
            const on = method === m.id;
            return (
              <Pressable
                key={m.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: !m.enabled }}
                disabled={!m.enabled || pending}
                onPress={() => setChoice(m.id)}
                style={[styles.method, on && styles.methodOn, !m.enabled && { opacity: 0.5 }]}
              >
                <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? colors.primary : colors.subtle} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.methodTitle}>{m.title}</Text>
                  <Text style={ui.muted}>{options && !m.enabled ? "Not available right now" : m.text}</Text>
                </View>
                <Ionicons name={m.icon} size={26} color={colors.primary} />
              </Pressable>
            );
          })}
        </View>
        {method === "KHALTI" && (
          <Text style={ui.muted}>Khalti opens in your browser. Come back to this app after paying.{options?.sandbox ? " Test mode: no real money is charged." : ""}</Text>
        )}
        {method === "CASH" && hold > 0 && <Text style={ui.muted}>Pay within {hold} minutes, or the seats are released.</Text>}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <ErrorBanner message={error ?? (optionsError ? errorMessage(optionsError) : null)} />
        {optionsError && !options ? (
          <Button title="Try again" onPress={() => void refetch()} />
        ) : (
          <Button
            title={method === "KHALTI" ? `Pay ${rs(total)} with Khalti` : "Confirm cash booking"}
            variant="cta"
            loading={pending}
            disabled={!method}
            onPress={() => method && onPay(method)}
          />
        )}
        <Button title="Change seats or details" variant="ghost" disabled={pending} onPress={onBack} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { height: 1, backgroundColor: colors.line },
  method: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  methodOn: { borderColor: colors.primary, backgroundColor: colors.tint },
  methodTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.heading },
  footer: { backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm },
});
