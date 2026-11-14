import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/shell/AdminShell";

/**
 * The admin area is gated by client-side auth (token in localStorage), so its pages
 * are intentionally not part of the prerendered shell. Opt out of instant-navigation
 * validation for navigations into /admin.
 */
export const instant = false;

export const metadata: Metadata = {
  title: { default: "Admin — Salyan Mini Micro", template: "%s · Admin — Salyan Mini Micro" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
