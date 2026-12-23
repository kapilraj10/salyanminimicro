import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { counts, layoutFor, states, statusOf, type SeatProps, type Status } from "@/lib/seats";

export function SeatMap(props: SeatProps) {
  const { front, rows } = layoutFor(props.capacity);
  const totals = counts(props);

  const label = (key: Status) => key === "blocked" ? "unavailable" : key;

  function seat(id: number | null, index: number) {
    if (id === null) return <View key={index} style={styles.space} />;
    const status = statusOf(id, props);
    const { color, mark } = states[status];
    const selected = status === "selected";
    const disabled = !props.onToggle || (!selected && status !== "available");
    const ink = selected ? "white" : "#132f44";
    return (
      <Pressable
        key={index}
        disabled={disabled}
        onPress={() => props.onToggle?.(id)}
        accessibilityRole="button"
        accessibilityLabel={`Seat ${id}, ${label(status)}`}
        accessibilityState={{ disabled, selected }}
        style={({ pressed }) => [
          styles.seat,
          { borderColor: color, backgroundColor: selected ? color : color + "10", opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <View style={[styles.arm, { left: -2, backgroundColor: color }]} />
        <Text style={[styles.number, { color: ink }]}>{id}</Text>
        <Text style={[styles.mark, { color: ink }]}>{mark}</Text>
        <View style={[styles.arm, { right: -2, backgroundColor: color }]} />
      </Pressable>
    );
  }

  return (
    <View style={styles.map}>
      <View style={styles.legend} accessibilityLiveRegion="polite">
        <Text style={styles.label}>{props.capacity} Seats</Text>
        {(Object.keys(states) as Status[]).map(key => (
          <View key={key} style={styles.line}>
            <Text style={[styles.badge, { borderColor: states[key].color }]}>{states[key].mark}</Text>
            <Text style={styles.label}>{label(key)} {totals[key]}</Text>
          </View>
        ))}
      </View>
      <View style={styles.bus}>
        <View style={styles.front}>
          <Text style={styles.frontLabel}>↑ Front</Text>
          {front?.map(seat)}
          <Pressable disabled accessibilityRole="button" accessibilityState={{ disabled: true }}
            accessibilityLabel="Driver, permanently occupied" style={[styles.seat, styles.driver]}>
            <View style={[styles.arm, { left: -2, backgroundColor: "#991b1b" }]} />
            <MaterialCommunityIcons name="steering" size={20} color="white" />
            <Text style={styles.direction}>Driver</Text>
            <View style={[styles.arm, { right: -2, backgroundColor: "#991b1b" }]} />
          </Pressable>
        </View>
        {rows.map(([left, right], index) => (
          <View key={index} style={styles.row}>
            {left.map(seat)}
            {right.length > 0 && <View style={styles.aisle}><View style={styles.divider} /></View>}
            {right.map(seat)}
          </View>
        ))}
        <View style={styles.rear}><Text style={styles.direction}>↓ Rear</Text></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { alignItems: "center", gap: 16, width: "100%" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  line: { flexDirection: "row", alignItems: "center", gap: 5 },
  label: { color: "#173047", fontWeight: "600", textTransform: "capitalize" },
  badge: { color: "#173047", borderRadius: 6, borderWidth: 2, fontWeight: "bold", width: 20, textAlign: "center" },
  bus: { width: "100%", maxWidth: 304, padding: 7, gap: 10, borderRadius: 22, borderTopLeftRadius: 42,
    borderTopRightRadius: 42, borderColor: "#c3d1dc", borderWidth: 3, backgroundColor: "#f6f9fc" },
  front: { flexDirection: "row", alignItems: "center", gap: 5, padding: 6,
    borderBottomWidth: 1, borderColor: "#c3d1dc" },
  frontLabel: { flex: 1, color: "#173047", fontWeight: "700", textAlign: "center" },
  driver: { flex: 0, minWidth: 72, width: 72, backgroundColor: states.booked.color, borderColor: states.booked.color, gap: 3 },
  direction: { color: "white", fontWeight: "600" },
  rear: { backgroundColor: "#18364b", borderRadius: 12, alignSelf: "center", width: "60%", alignItems: "center", padding: 3 },
  row: { flexDirection: "row", gap: 4 },
  aisle: { width: "9%", alignItems: "center" },
  divider: { height: "100%", width: 2, backgroundColor: "#cedae3" },
  space: { flex: 1 },
  seat: { flex: 1, minHeight: 54, alignItems: "center", justifyContent: "center", borderWidth: 2,
    borderBottomWidth: 6, borderRadius: 14, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  arm: { position: "absolute", bottom: 1, height: "54%", width: 5, borderRadius: 4 },
  number: { fontWeight: "bold", fontSize: 16 },
  mark: { position: "absolute", right: 4, top: 0, fontSize: 12, fontWeight: "bold" },
});
