import type { Notice } from "@/lib/renewals";
import { useMemo, useState } from "react";
import { Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { errorMessage, get, type Route } from "@/lib/api";
import { formatDuration, formatYmd, localYmd, nepalYmd, placeLabel, rs, ymdToDate } from "@/lib/format";
import { PlacePicker } from "@/components/PlacePicker";
import { Button, Card, ErrorBanner, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors, fonts, radius, space } from "@/theme";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState(nepalYmd());
  const [showPicker, setShowPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inbox = useQuery({
    queryKey: ["driver", user?.id, "notifications"],
    queryFn: () => get<Notice[]>("/renewals/notifications"),
    enabled: user?.role === "DRIVER",
    refetchInterval: 30000,
  });
  const unread = inbox.data?.filter(n => !n.readAt).length ?? 0;
  const routes = useQuery({ queryKey: ["routes"], queryFn: () => get<Route[]>("/routes") });
  const places = useQuery({ queryKey: ["places"], queryFn: () => get<string[]>("/routes/places") });

  // Only offer destinations that have a route from the chosen origin.
  const destinations = useMemo(() => {
    const all = places.data ?? [];
    if (!from || !routes.data) return all.filter((p) => p !== from);
    const reachable = routes.data.filter((r) => r.origin === from).map((r) => r.destination);
    return reachable.length ? [...new Set(reachable)].sort() : all.filter((p) => p !== from);
  }, [from, places.data, routes.data]);

  const quickDays = [
    { label: "Today", ymd: nepalYmd(0) },
    { label: "Tomorrow", ymd: nepalYmd(1) },
    { label: "Day after", ymd: nepalYmd(2) },
  ];

  const search = (f = from, t = to) => {
    if (!f || !t) return setError("Choose where you are travelling from and to.");
    if (f === t) return setError("From and To cannot be the same.");
    setError(null);
    router.push({ pathname: "/search", params: { from: f, to: t, date } });
  };

  const refreshing = routes.isRefetching || places.isRefetching;

  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={{ paddingBottom: space.xl }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void Promise.all([routes.refetch(), places.refetch()])}
          tintColor={colors.white}
        />
      }
    >
      <View style={[styles.hero, { paddingTop: insets.top + space.lg }]}>
      <View style={styles.brandRow}>
        <Image
          source={require("../../../assets/salyan_logo_HD_transparent.png")}
          accessibilityLabel="Salyan Mini Micro logo"
          resizeMode="contain"
          style={styles.logo}
        />
        <Text style={styles.brand}>Salyan Mini Micro</Text>
      </View>
        <Text style={styles.heroTitle}>{user ? `Namaste, ${user.name.split(" ")[0]}!` : "Choose your seat from home"}</Text>
        <Text style={styles.heroSub}>Book mini and micro bus tickets and get a QR ticket on your phone.</Text>
      </View>

      <View style={{ paddingHorizontal: space.lg, marginTop: -space.xl, gap: space.lg }}>
        {user?.role === "DRIVER" && (
          <Card>
            <Button title={`My Vehicle Documents${unread ? " · " + unread + " unread" : ""}`} icon="notifications-outline" onPress={() => router.push("/documents")} />
          </Card>
        )}
        <Card style={styles.searchCard}>
          <View>
            <PlacePicker
              label="From"
              icon="radio-button-on"
              value={from}
              places={places.data ?? []}
              onChange={(p) => {
                setFrom(p);
                if (p === to) setTo("");
              }}
            />
            <Pressable
              onPress={() => {
                setFrom(to);
                setTo(from);
              }}
              style={styles.swap}
              accessibilityRole="button"
              accessibilityLabel="Swap places"
              hitSlop={8}
            >
              <Ionicons name="swap-vertical" size={20} color={colors.primary} />
            </Pressable>
            <View style={{ height: space.sm }} />
            <PlacePicker label="To" icon="location" value={to} places={destinations} onChange={setTo} />
          </View>

          <View style={{ gap: space.sm }}>
            <Text style={ui.label}>Travel date</Text>
            <View style={styles.chips}>
              {quickDays.map((d) => (
                <Chip key={d.ymd} label={d.label} active={date === d.ymd} onPress={() => setDate(d.ymd)} />
              ))}
              <Chip
                label={quickDays.some((d) => d.ymd === date) ? "Pick date" : formatYmd(date)}
                icon="calendar-outline"
                active={!quickDays.some((d) => d.ymd === date)}
                onPress={() => setShowPicker(true)}
              />
            </View>
            <Text style={ui.muted}>{formatYmd(date)}</Text>
            {showPicker && (
              <DateTimePicker
                value={ymdToDate(date)}
                mode="date"
                minimumDate={ymdToDate(nepalYmd())}
                display={Platform.OS === "ios" ? "inline" : "default"}
                onValueChange={(_e, picked) => {
                  setDate(localYmd(picked));
                  if (Platform.OS !== "ios") setShowPicker(false);
                }}
                onDismiss={() => setShowPicker(false)}
              />
            )}
            {showPicker && Platform.OS === "ios" && <Button title="Done" variant="ghost" onPress={() => setShowPicker(false)} />}
          </View>

          <ErrorBanner message={error ?? (places.error ? errorMessage(places.error) : null)} />
          <Button title="Search buses" icon="search" variant="primary" onPress={() => search()} />
        </Card>

        <Text style={ui.h2}>Popular routes</Text>
        {routes.isLoading && <Text style={ui.muted}>Loading routes…</Text>}
        {routes.data?.length === 0 && <Text style={ui.muted}>No routes yet.</Text>}
        {routes.data?.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => {
              setFrom(r.origin);
              setTo(r.destination);
              search(r.origin, r.destination);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.route, pressed && { borderColor: colors.primary }]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.routeTitle}>
                {placeLabel(r.origin, true)} → {placeLabel(r.destination, true)}
              </Text>
              <Text style={ui.muted}>
                {formatDuration(r.durationMinutes)}
                {r.distanceKm ? ` · ${r.distanceKm} km` : ""}
                {r._count ? ` · ${r._count.trips} upcoming trips` : ""}
              </Text>
            </View>
            <Text style={styles.routeFare}>{rs(r.baseFare)}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.primary} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && { backgroundColor: colors.primary, borderColor: colors.primary }]}
    >
      {icon && <Ionicons name={icon} size={14} color={active ? colors.white : colors.primary} />}
      <Text style={[styles.chipText, active && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: space.lg, paddingBottom: space.xl + space.lg, gap: space.sm },
  brandRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  logo: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.white },
  brand: { color: colors.white, fontFamily: fonts.bold, fontSize: 18 },
  heroTitle: { color: colors.white, fontSize: 26, fontFamily: fonts.extraBold },
  heroSub: { color: colors.onPrimary, fontSize: 16, fontFamily: fonts.regular },
  searchCard: { gap: space.lg, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  swap: {
    position: "absolute",
    right: space.lg,
    top: "50%",
    marginTop: -18,
    zIndex: 1,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderColor: colors.field,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.white,
  },
  chipText: { color: colors.primary, fontFamily: fonts.bold, fontSize: 16 },
  route: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  routeTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.heading },
  routeFare: { fontSize: 16, fontFamily: fonts.extraBold, color: colors.primary },
});
