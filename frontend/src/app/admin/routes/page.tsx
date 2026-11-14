import { RoutesPage } from "@/components/admin/routes/RoutesPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Routes" };

export default function Page() {
  return <RoutesPage />;
}
