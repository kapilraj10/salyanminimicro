import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { SeatMap } from "@/components/SeatMap";
import { Button, Card, ErrorBanner, Loading, styles as ui } from "@/components/ui";
import { errorMessage, get, type Trip } from "@/lib/api";
import { formatDateTime, placeLabel } from "@/lib/format";
import { useAuthStore } from "@/store/auth";
import { space } from "@/theme";

/** Read-only seat maps for the trips of a driver's assigned vehicles. */
export default function DriverTrips() {
  const user = useAuthStore((s) => s.user);
  if (user?.role !== "DRIVER")
    return (
      <View style={ui.content}>
        <Text style={ui.h2}>Sign in with your driver account.</Text>
      </View>
    );
  return <Trips key={user.id} driverId={user.id} />;
}

function Trips({ driverId }: { driverId: string }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<string | null>(null);
  const trips = useQuery({
    queryKey: ["driver", driverId, "trips"],
    queryFn: () => get<Trip[]>("/trips/assigned"),
    refetchInterval: 30000,
    staleTime: 0,
  });
  if (trips.isLoading) return <Loading />;
  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={[ui.content, { paddingBottom: insets.bottom + space.lg }]}
      refreshControl={<RefreshControl refreshing={trips.isRefetching} onRefresh={() => void trips.refetch()} />}
    >
      <ErrorBanner message={trips.error ? errorMessage(trips.error) : null} />
      {trips.data?.length === 0 && (
        <Card>
          <Text style={ui.h2}>No upcoming trips</Text>
          <Text style={ui.muted}>Trips of your assigned vehicles appear here.</Text>
        </Card>
      )}
      {trips.data?.map((trip) => (
        <Card key={trip.id}>
          <Text style={ui.h2}>
            {placeLabel(trip.route.origin, true)} → {placeLabel(trip.route.destination, true)}
          </Text>
          <Text style={ui.muted}>
            {formatDateTime(trip.departureAt)} · {trip.vehicle.plateNumber}
          </Text>
          <Text style={ui.muted}>
            {trip.bookedCount} booked · {trip.availableSeats} available
          </Text>
          <Button
            title={open === trip.id ? "Hide seats" : "Show seats"}
            variant="outline"
            onPress={() => setOpen(open === trip.id ? null : trip.id)}
          />
          {open === trip.id && trip.seatLayout && <SeatMap {...trip} layout={trip.seatLayout} />}
        </Card>
      ))}
    </ScrollView>
  );
}
