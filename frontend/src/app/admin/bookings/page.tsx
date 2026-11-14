import { Suspense } from "react";
import { BookingsPage } from "@/components/admin/bookings/BookingsPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Bookings" };

export default function Page() {
  return (
    <Suspense>
      <BookingsPage />
    </Suspense>
  );
}
