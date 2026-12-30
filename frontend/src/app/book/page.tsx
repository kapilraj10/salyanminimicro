import { Suspense } from "react";
import { PageShell } from "@/components/shared/PageShell";
import { BookTrip } from "./BookTrip";

export const metadata = { title: "Choose seats — Salyan Mini Micro" };

export default function BookPage() {
  return (
    <PageShell journey>
      <Suspense>
        <BookTrip />
      </Suspense>
    </PageShell>
  );
}
