import { DashboardPage } from "@/components/admin/pages/DashboardPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Dashboard" };

export default function Page() {
  return <DashboardPage />;
}
