import { CountersPage } from "@/components/admin/counters/CountersPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Counters" };

export default function Page() {
  return <CountersPage />;
}
