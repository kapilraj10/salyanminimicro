import { SettingsPage } from "@/components/admin/settings/SettingsPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Settings" };

export default function Page() {
  return <SettingsPage />;
}
