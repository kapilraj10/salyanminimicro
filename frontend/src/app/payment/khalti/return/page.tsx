import { Suspense } from "react";
import { PageShell } from "@/components/shared/PageShell";
import { PaymentResult } from "./PaymentResult";

export const metadata = {
  title: "Payment — Salyan Mini Micro",
  robots: { index: false, follow: false },
  // The address holds payment references: do not pass it on to other sites.
  referrer: "no-referrer" as const,
};

export default function KhaltiReturnPage() {
  return (
    <PageShell>
      <Suspense>
        <PaymentResult />
      </Suspense>
    </PageShell>
  );
}
