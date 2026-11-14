import { VehiclesPage } from "@/components/admin/vehicles/VehiclesPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Vehicles" };

export default function Page() {
  return <VehiclesPage />;
}
