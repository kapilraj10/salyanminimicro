import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { colors, fonts, radius } from "@/theme";

const SEAT = 50;
const GAP = 8;

/**
 * Same layout as the website: driver at the front, then rows with an aisle.
 * Small vans (≤15 seats) use 1+2 rows; larger vehicles use 2+2.
 */
export function SeatMap({
  capacity,
  booked,
  selected,
  onToggle,
}: {
  capacity: number;
  booked: number[];
  selected: number[];
  onToggle: (seat: number) => void;
}) {
  const left = capacity <= 15 ? 1 : 2;
  const perRow = left + 2;
  const seats = Array.from({ length: capacity }, (_, i) => i + 1);
  const rows: number[][] = [];
  for (let i = 0; i < seats.length; i += perRow) rows.push(seats.slice(i, i + perRow));
  const bookedSet = new Set(booked);

  const seat = (n: number) => {
    const isBooked = bookedSet.has(n);
    const isSelected = selected.includes(n);
    const fg = isBooked ? "#9aa5a9" : isSelected ? colors.white : colors.primary;
    return (
      <Pressable
        key={n}
        disabled={isBooked}
        onPress={() => onToggle(n)}
        accessibilityRole="button"
        accessibilityLabel={`Seat ${n}${isBooked ? ", booked" : isSelected ? ", selected" : ", available"}`}
        accessibilityState={{ disabled: isBooked, selected: isSelected }}
        hitSlop={2}
        style={({ pressed }) => [
          styles.seat,
          isBooked && styles.booked,
          isSelected && styles.selected,
          !isBooked && !isSelected && pressed && { backgroundColor: colors.tint },
        ]}
      >
        <MaterialCommunityIcons name="seat-passenger" size={16} color={fg} />
        <Text style={[styles.seatText, { color: fg }]}>{n}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ alignItems: "center", gap: 16 }}>
      <View style={styles.bus}>
        <View style={styles.front}>
          <Text style={styles.frontText}>Front</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <MaterialCommunityIcons name="steering" size={20} color={colors.subtle} />
            <Text style={styles.frontText}>Driver</Text>
          </View>
        </View>
        {rows.map((row, i) => (
          <View key={i} style={{ flexDirection: "row", gap: GAP }}>
            <View style={{ flexDirection: "row", gap: GAP, width: left * (SEAT + GAP) - GAP }}>{row.slice(0, left).map(seat)}</View>
            <View style={{ width: 22 }} />
            <View style={{ flexDirection: "row", gap: GAP }}>{row.slice(left).map(seat)}</View>
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <Legend style={styles.seat} label="Available" />
        <Legend style={[styles.seat, styles.selected]} label="Selected" />
        <Legend style={[styles.seat, styles.booked]} label="Booked" />
      </View>
    </View>
  );
}

function Legend({ style, label }: { style: object; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={[style, { width: 16, height: 16, borderRadius: 4 }]} />
      <Text style={{ color: colors.subtle, fontSize: 16, fontFamily: fonts.regular }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bus: {
    gap: 10,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  front: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingBottom: 10,
  },
  frontText: { color: colors.subtle, fontSize: 16, fontFamily: fonts.medium },
  seat: {
    width: SEAT,
    height: SEAT,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: "rgba(32,63,117,0.4)",
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  booked: { backgroundColor: colors.lineSoft, borderColor: colors.line },
  seatText: { fontSize: 16, fontFamily: fonts.extraBold },
  legend: { flexDirection: "row", gap: 16, flexWrap: "wrap", justifyContent: "center" },
});
