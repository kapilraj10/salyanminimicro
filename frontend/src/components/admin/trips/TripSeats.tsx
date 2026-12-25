"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SeatMap } from "@/components/shared/SeatMap";
import { Button } from "@/components/admin/ui/button";
import { BlockSkeleton, ErrorState } from "@/components/admin/ui/states";
import { api, useAdminMutation } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { errorMessage, get, type SeatMark, type Trip } from "@/lib/api";
import { labelsFor } from "@/lib/seats";

const MARKS: SeatMark[] = ["RESERVED", "PACKED", "UNAVAILABLE", "AVAILABLE"];

/** Hold seats of one trip, or release them. Booked seats are changed from Bookings. */
export function TripSeats({ tripId }: { tripId: string }) {
  const { t } = useAdminT();
  const T = t.trips;
  const qc = useQueryClient();
  const [chosen, setChosen] = useState<number[]>([]);
  const { data: trip, isLoading, error } = useQuery({ queryKey: ["trip", tripId], queryFn: () => get<Trip>(`/trips/${tripId}`), staleTime: 0 });
  const save = useAdminMutation((status: SeatMark) => api.markSeats({ id: tripId, seatNumbers: chosen, status }), {
    success: t.common.saved,
    invalidate: [["admin", "trips"]],
    onSuccess: (updated) => { setChosen([]); qc.setQueryData(["trip", tripId], updated); },
  });
  if (isLoading) return <BlockSkeleton className="h-80" />;
  if (error || !trip?.seatLayout) return <ErrorState title={t.common.errorTitle} message={errorMessage(error)} />;
  // Chosen seats show as selected whatever they are marked as now.
  const rest = (seats?: number[]) => seats?.filter((n) => !chosen.includes(n));
  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-sm text-ink-3">{T.seatsHint}</p>
      <SeatMap manage layout={trip.seatLayout} bookedSeats={trip.bookedSeats} selected={chosen}
        reservedSeats={rest(trip.reservedSeats)} packedSeats={rest(trip.packedSeats)} unavailableSeats={rest(trip.unavailableSeats)}
        onToggle={(n) => setChosen(chosen.includes(n) ? chosen.filter((x) => x !== n) : [...chosen, n])} />
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stroke pt-4">
        <span className="mr-auto text-sm font-semibold text-ink-1">{chosen.length ? labelsFor(chosen, trip.seatLayout).join(", ") : "—"}</span>
        {MARKS.map((mark) => (
          <Button key={mark} variant={mark === "AVAILABLE" ? "primary" : "secondary"} disabled={!chosen.length || save.isPending} onClick={() => save.mutate(mark)}>
            {T.marks[mark]}
          </Button>
        ))}
      </div>
    </div>
  );
}
