import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { errorMessage, get, type Trip } from "@/lib/api";
import { formatYmd, nepalYmd, placeLabel } from "@/lib/format";
import { TripCard } from "@/components/TripCard";
import { EmptyState, ErrorBanner, Loading, styles as ui } from "@/components/ui";
import { colors, fonts, space } from "@/theme";

/** Add days to a YYYY-MM-DD string. */
const shift = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export default function SearchScreen() {
  const { from = "", to = "", date = nepalYmd() } = useLocalSearchParams<{ from: string; to: string; date: string }>();
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["search", from, to, date],
    queryFn: () => get<Trip[]>("/trips/search", { from, to, date }),
    enabled: !!from && !!to,
  });

  const canGoBack = date > nepalYmd();
  const setDate = (ymd: string) => router.setParams({ date: ymd });

  return (
    <View style={ui.screen}>
      <Stack.Screen options={{ title: `${placeLabel(from, true)} → ${placeLabel(to, true)}` }} />

      <View style={styles.dateBar}>
        <Pressable
          onPress={() => setDate(shift(date, -1))}
          disabled={!canGoBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          style={{ opacity: canGoBack ? 1 : 0.3 }}
        >
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </Pressable>
        <Text style={styles.dateText}>{formatYmd(date)}</Text>
        <Pressable onPress={() => setDate(shift(date, 1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Next day">
          <Ionicons name="chevron-forward" size={24} color={colors.primary} />
        </Pressable>
      </View>

      {isLoading ? (
        <Loading label="Finding vehicles…" />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(t) => t.id}
          contentContainerStyle={[ui.content, { flexGrow: 1 }]}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />}
          ListHeaderComponent={
            <>
              <ErrorBanner message={error ? errorMessage(error) : null} />
              {!!data?.length && <Text style={ui.muted}>{data.length} trip{data.length === 1 ? "" : "s"} found · times are Nepal time</Text>}
            </>
          }
          ListEmptyComponent={
            error ? undefined : (
              <EmptyState
                icon="bus-outline"
                title="No vehicles on this day"
                message="Try the next day, or call the counter for more departures."
              />
            )
          }
          renderItem={({ item }) => <TripCard trip={item} onPress={() => router.push(`/book/${item.id}`)} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dateBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  dateText: { fontSize: 16, fontFamily: fonts.bold, color: colors.heading },
});
