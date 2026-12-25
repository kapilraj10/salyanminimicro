import { useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { errorMessage, get, type Booking } from "@/lib/api";
import { ticketSeats } from "@/lib/seats";
import { bookingStatus } from "@/lib/booking";
import { formatDateTime, placeLabel, rs } from "@/lib/format";
import { Badge, Button, EmptyState, ErrorBanner, Loading, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors, fonts, radius, space } from "@/theme";

export default function TicketsScreen() {
  const user = useAuthStore((s) => s.user);
  if (!user) {
    return (
      <View style={ui.screen}>
        <EmptyState
          icon="ticket-outline"
          title="Your tickets live here"
          message="Log in to see your bookings and QR tickets."
          action={<Button title="Log in" icon="log-in-outline" onPress={() => router.push("/login")} style={{ alignSelf: "stretch" }} />}
        />
      </View>
    );
  }
  return <TicketList />;
}

function TicketList() {
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => get<Booking[]>("/bookings/me"),
  });

  if (isLoading) return <Loading />;

  const upcoming = (data ?? [])
    .filter((b) => ["upcoming", "pending"].includes(bookingStatus(b).key))
    .sort((a, b) => a.trip.departureAt.localeCompare(b.trip.departureAt));
  const past = (data ?? []).filter((b) => !["upcoming", "pending"].includes(bookingStatus(b).key));
  const list = tab === "upcoming" ? upcoming : past;

  return (
    <View style={ui.screen}>
      <View style={styles.segment}>
        {(["upcoming", "past"] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            style={[styles.segmentItem, tab === t && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, tab === t && { color: colors.white }]}>
              {t === "upcoming" ? `Upcoming (${upcoming.length})` : `Past & cancelled (${past.length})`}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={list}
        keyExtractor={(b) => b.id}
        contentContainerStyle={[ui.content, { flexGrow: 1 }]}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />}
        ListHeaderComponent={<ErrorBanner message={error ? errorMessage(error) : null} />}
        ListEmptyComponent={
          error ? undefined : (
            <EmptyState
              icon="ticket-outline"
              title={tab === "upcoming" ? "No upcoming trips" : "Nothing here yet"}
              message={tab === "upcoming" ? "Book a seat and your QR ticket will appear here." : undefined}
              action={
                tab === "upcoming" ? (
                  <Button title="Book a trip" onPress={() => router.navigate("/")} style={{ alignSelf: "stretch" }} />
                ) : undefined
              }
            />
          )
        }
        renderItem={({ item: b }) => {
          const status = bookingStatus(b);
          return (
            <Pressable
              onPress={() => router.push(status.key === "pending" ? `/payment/${b.id}` : `/ticket/${b.id}`)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.card, pressed && { borderColor: colors.primary }, status.key === "cancelled" && { opacity: 0.6 }]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.route}>
                  {placeLabel(b.trip.route.origin, true)} → {placeLabel(b.trip.route.destination, true)}
                </Text>
                <Text style={styles.date}>{formatDateTime(b.trip.departureAt)}</Text>
                <Text style={ui.muted}>
                  Seat {ticketSeats(b.seats)} · {b.trip.vehicle.plateNumber} · {rs(b.totalAmount)}
                </Text>
                <View style={{ flexDirection: "row", gap: space.sm, marginTop: 4 }}>
                  <Badge label={status.label} tone={status.tone} />
                  {status.key !== "pending" && <Text style={styles.code}>{b.ticketCode}</Text>}
                </View>
              </View>
              <Ionicons name={status.key === "pending" ? "chevron-forward" : "qr-code-outline"} size={36} color={colors.primary} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: "row",
    margin: space.lg,
    marginBottom: 0,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 4,
  },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, alignItems: "center" },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { fontFamily: fonts.bold, color: colors.primary, fontSize: 16 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: space.lg,
  },
  date: { color: colors.body, fontFamily: fonts.regular, fontSize: 16 },
  route: { fontSize: 17, fontFamily: fonts.extraBold, color: colors.heading },
  code: { fontFamily: fonts.bold, color: colors.heading, fontSize: 16, alignSelf: "center" },
});
