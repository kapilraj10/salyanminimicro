import { Suspense } from "react";
import { PaymentsPage } from "@/components/admin/payments/PaymentsPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Payments" };

export default function Page() {
  return (
    <Suspense>
      <PaymentsPage />
    </Suspense>
  );
}
