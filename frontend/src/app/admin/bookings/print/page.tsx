import { Suspense } from "react";
import { PrintTicketPage } from "@/components/admin/bookings/PrintTicketPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Print ticket" };

export default function Page() {
  return (
    <Suspense>
      <PrintTicketPage />
    </Suspense>
  );
}
