import { Suspense } from "react";
import { TripsPage } from "@/components/admin/trips/TripsPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Trips & Schedules" };

export default function Page() {
  return (
    <Suspense>
      <TripsPage />
    </Suspense>
  );
}
