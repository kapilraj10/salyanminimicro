import { UsersPage } from "@/components/admin/users/UsersPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Staff & Users" };

export default function Page() {
  return <UsersPage />;
}
