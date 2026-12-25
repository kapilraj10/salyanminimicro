import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import {
  banks,
  cabinWidth,
  capacityOf,
  counts,
  crewColor,
  SEAT_GAP,
  seatLabel,
  seatWidth,
  states,
  statusOf,
  type PassengerSeat,
  type SeatCell,
  type SeatProps,
  type Status,
} from "@/lib/seats";
import { colors, fonts } from "@/theme";

const PADDING = 12;
const BORDER = 3;

/**
 * Seats have an explicit width and height computed from the measured vehicle
 * width. Nothing here uses flex or percentage heights: inside a ScrollView the
 * row height is undefined and Yoga resolves "100%" to thousands of points.
 */
export function SeatMap(props: SeatProps) {
  const { layout } = props;
  const [space, setSpace] = useState(0);
  const totals = counts(props);
  const width = seatWidth(layout, space - 2 * (PADDING + BORDER));
  const cabin = cabinWidth(layout, width);

  const cell = (item: SeatCell, index: number) => {
    if (!item) return <View key={index} style={{ width, height: seatHeight(width) }} />;
    if (item.type === "conductor") return <CrewSeat key={index} role="Conductor" width={width} />;
    return <Seat key={item.number} seat={item} status={statusOf(item, props)} width={width} onToggle={props.onToggle} />;
  };
  const driver = <CrewSeat role="Driver" width={width} />;
  const front = <View style={styles.bank}>{layout.front.map(cell)}</View>;

  return (
    <View style={styles.map} onLayout={(e) => setSpace(e.nativeEvent.layout.width)}>
      <View style={styles.legend} accessibilityLiveRegion="polite">
        <Text style={styles.total}>{capacityOf(layout)} passenger seats</Text>
        {(Object.keys(states) as Status[]).map((key) => (
          <View key={key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: states[key].color }]}>
              <Text style={styles.swatchMark} allowFontScaling={false}>{states[key].mark}</Text>
            </View>
            <Text style={styles.legendText}>{key} {totals[key]}</Text>
          </View>
        ))}
      </View>
      {space > 0 && (
        <View style={styles.bus}>
          <Text style={styles.end}>FRONT</Text>
          <View style={[styles.row, { width: cabin }]}>
            {layout.driverSide === "left" ? driver : front}
            {layout.driverSide === "left" ? front : driver}
          </View>
          <View style={[styles.bulkhead, { width: cabin }]} />
          {layout.rows.map((row, index) => {
            const [left, right] = banks(row);
            if (!right.length) {
              return <View key={index} style={[styles.row, styles.bench, { width: cabin }]}>{left.map(cell)}</View>;
            }
            return (
              <View key={index} style={[styles.row, { width: cabin }]}>
                <View style={styles.bank}>{left.map(cell)}</View>
                <View style={[styles.aisle, { height: seatHeight(width) }]} />
                <View style={styles.bank}>{right.map(cell)}</View>
              </View>
            );
          })}
          <Text style={styles.end}>REAR</Text>
        </View>
      )}
    </View>
  );
}

const seatHeight = (width: number) => Math.round(width * 1.08);

type SeatItemProps = { seat: PassengerSeat; status: Status; width: number; onToggle?: (seat: number) => void };

function Seat({ seat, status, width, onToggle }: SeatItemProps) {
  const selected = status === "selected";
  const disabled = !onToggle || (!selected && status !== "available");
  const label = seatLabel(seat);
  return (
    <Pressable
      disabled={disabled}
      onPress={() => onToggle?.(seat.number)}
      hitSlop={SEAT_GAP / 2}
      accessibilityRole="button"
      accessibilityLabel={`Seat ${label}, ${status}`}
      accessibilityState={{ disabled, selected }}
      style={({ pressed }) => ({ width, height: seatHeight(width), opacity: pressed ? 0.7 : 1 })}
    >
      <SeatShape color={states[status].color} width={width}>
        <Text
          style={[styles.number, { fontSize: label.length > 3 ? width * 0.26 : width * 0.36 }]}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {label}
        </Text>
        <Text style={[styles.mark, { fontSize: width * 0.24, lineHeight: width * 0.27 }]} allowFontScaling={false}>
          {states[status].mark}
        </Text>
      </SeatShape>
    </Pressable>
  );
}

function CrewSeat({ role, width }: { role: "Driver" | "Conductor"; width: number }) {
  return (
    <View accessible accessibilityLabel={`${role} seat, not for booking`} style={{ width, height: seatHeight(width) }}>
      <SeatShape color={crewColor} width={width}>
        <MaterialCommunityIcons name={role === "Driver" ? "steering" : "account-tie"} size={width * 0.4} color="white" />
        <Text style={[styles.crew, { fontSize: width * (role === "Driver" ? 0.18 : 0.155) }]} numberOfLines={1} allowFontScaling={false}>{role}</Text>
      </SeatShape>
    </View>
  );
}

/** Cushion with armrests, and a backrest along the rear edge. */
function SeatShape({ color, width, children }: { color: string; width: number; children: React.ReactNode }) {
  const height = seatHeight(width);
  const arm = { position: "absolute" as const, top: height * 0.3, width: width * 0.11, height: height * 0.5, borderRadius: 4, backgroundColor: color };
  return (
    <>
      <View style={[arm, { left: 0 }]} />
      <View style={[arm, { right: 0 }]} />
      <View style={[styles.cushion, { left: width * 0.06, width: width * 0.88, height: height * 0.86, backgroundColor: color }]}>{children}</View>
      <View style={[styles.backrest, { left: width * 0.03, width: width * 0.94, height: height * 0.2, backgroundColor: color }]}>
        <View style={styles.shade} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  map: { alignItems: "center", gap: 16, alignSelf: "stretch" },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6, justifyContent: "center" },
  total: { width: "100%", textAlign: "center", color: colors.heading, fontFamily: fonts.bold, fontSize: 16 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendText: { color: colors.body, fontFamily: fonts.medium, fontSize: 14, textTransform: "capitalize" },
  swatch: { width: 20, height: 20, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  swatchMark: { color: "white", fontSize: 12, lineHeight: 15, fontWeight: "bold" },
  bus: {
    alignItems: "center",
    gap: 10,
    padding: PADDING,
    borderWidth: BORDER,
    borderColor: "#C3D1DC",
    backgroundColor: "#F6F9FC",
    borderRadius: 20,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
  },
  end: { color: colors.subtle, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 2 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  bench: { justifyContent: "center", gap: SEAT_GAP },
  bank: { flexDirection: "row", gap: SEAT_GAP },
  bulkhead: { height: 2, backgroundColor: "#C3D1DC" },
  aisle: { width: 0, borderLeftWidth: 2, borderStyle: "dashed", borderColor: "#B4C4D1" },
  cushion: { position: "absolute", top: 0, alignItems: "center", justifyContent: "center", borderRadius: 10, paddingBottom: 3 },
  backrest: { position: "absolute", bottom: 0, borderRadius: 8, overflow: "hidden" },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.28)" },
  number: { color: "white", fontWeight: "800", includeFontPadding: false },
  mark: { color: "white", fontWeight: "800", includeFontPadding: false },
  crew: { color: "white", fontWeight: "700", includeFontPadding: false },
});
