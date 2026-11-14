import { PassengersPage } from "@/components/admin/users/UsersPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Passengers" };

export default function Page() {
  return <PassengersPage />;
}
