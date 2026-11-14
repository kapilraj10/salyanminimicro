import { PageShell } from "@/components/shared/PageShell";
import { MyTickets } from "./MyTickets";

export const metadata = { title: "My tickets — Salyan Mini Micro" };

export default function MyTicketsPage() {
  return (
    <PageShell>
      <MyTickets />
    </PageShell>
  );
}
