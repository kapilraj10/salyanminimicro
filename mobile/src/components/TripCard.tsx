import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { Trip } from "@/lib/api";
import { formatDuration, formatTime, rs } from "@/lib/format";
import { colors, fonts, radius, space } from "@/theme";
import { Badge } from "./ui";

export function TripCard({ trip, onPress }: { trip: Trip; onPress: () => void }) {
  const full = trip.availableSeats <= 0;
  const arrival = new Date(new Date(trip.departureAt).getTime() + trip.route.durationMinutes * 60000).toISOString();
  return (
    <Pressable
      onPress={onPress}
      disabled={full}
      accessibilityRole="button"
      accessibilityLabel={`${formatTime(trip.departureAt)} departure, ${trip.availableSeats} seats left, ${rs(trip.fare)}`}
      style={({ pressed }) => [styles.card, pressed && { borderColor: colors.primary }, full && { opacity: 0.55 }]}
    >
      <View style={styles.top}>
        <View>
          <Text style={styles.time}>{formatTime(trip.departureAt)}</Text>
          <Text style={styles.muted}>Departure</Text>
        </View>
        <View style={styles.middle}>
          <Text style={styles.muted}>{formatDuration(trip.route.durationMinutes)}</Text>
          <View style={styles.line} />
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.time}>{formatTime(arrival)}</Text>
          <Text style={styles.muted}>Est. arrival</Text>
        </View>
      </View>

      <View style={styles.meta}>
        <Ionicons name="bus-outline" size={16} color={colors.subtle} />
        <Text style={styles.metaText} numberOfLines={1}>
          {trip.vehicle.name ? `${trip.vehicle.name} · ` : ""}
          {trip.vehicle.type} · {trip.vehicle.plateNumber}
        </Text>
        {trip.vehicle.isAC && <Badge label="AC" />}
      </View>

      <View style={styles.bottom}>
        <Text style={[styles.seats, { color: full ? colors.danger : trip.availableSeats <= 3 ? colors.primary : colors.success }]}>
          {full ? "Sold out" : `${trip.availableSeats} seats left`}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.fare}>{rs(trip.fare)}</Text>
          {!full && <Ionicons name="chevron-forward" size={18} color={colors.primary} />}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
  },
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  middle: { flex: 1, alignItems: "center", gap: 4 },
  line: { height: 2, alignSelf: "stretch", backgroundColor: colors.line, borderRadius: 1 },
  time: { fontSize: 20, fontFamily: fonts.extraBold, color: colors.heading },
  muted: { fontSize: 16, fontFamily: fonts.regular, color: colors.subtle },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { color: colors.body, fontSize: 16, fontFamily: fonts.regular, flexShrink: 1 },
  bottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    paddingTop: space.md,
  },
  seats: { fontFamily: fonts.bold, fontSize: 16 },
  fare: { fontSize: 18, fontFamily: fonts.extraBold, color: colors.primary },
});
