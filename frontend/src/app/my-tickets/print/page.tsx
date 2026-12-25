import { Suspense } from "react";
import { PageShell } from "@/components/shared/PageShell";
import { PrintMyTicket } from "./PrintMyTicket";

export const metadata = { title: "Ticket — Salyan Mini Micro" };

export default function Page() {
  return (
    <PageShell>
      <Suspense>
        <PrintMyTicket />
      </Suspense>
    </PageShell>
  );
}
