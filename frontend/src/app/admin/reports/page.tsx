import { ReportsPage } from "@/components/admin/reports/ReportsPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Reports & Analytics" };

export default function Page() {
  return <ReportsPage />;
}
