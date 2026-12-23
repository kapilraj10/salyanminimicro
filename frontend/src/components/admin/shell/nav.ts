import {
  BarChart3,
  Building2,
  Bus,
  CalendarClock,
  Files,
  CreditCard,
  Images,
  LayoutDashboard,
  MapPinned,
  Settings,
  Ticket,
  UserCog,
  Users,
} from "lucide-react";
import type { AdminDictionary } from "@/lib/admin/i18n";

type NavKey = Exclude<keyof AdminDictionary["nav"], "groups" | "collapse" | "expand" | "openMenu" | "viewSite">;
type GroupKey = keyof AdminDictionary["nav"]["groups"];

export type NavItem = { key: NavKey; href: string; icon: React.ComponentType<{ className?: string }> };

export const NAV: { group: GroupKey; items: NavItem[] }[] = [
  { group: "overview", items: [{ key: "dashboard", href: "/admin", icon: LayoutDashboard }] },
  {
    group: "operations",
    items: [
      { key: "bookings", href: "/admin/bookings", icon: Ticket },
      { key: "trips", href: "/admin/trips", icon: CalendarClock },
      { key: "routes", href: "/admin/routes", icon: MapPinned },
      { key: "vehicles", href: "/admin/vehicles", icon: Bus },
      { key: "documents", href: "/admin/documents", icon: Files },
    ],
  },
  {
    group: "people",
    items: [
      { key: "passengers", href: "/admin/passengers", icon: Users },
      { key: "users", href: "/admin/users", icon: UserCog },
      { key: "counters", href: "/admin/counters", icon: Building2 },
    ],
  },
  {
    group: "finance",
    items: [
      { key: "payments", href: "/admin/payments", icon: CreditCard },
      { key: "reports", href: "/admin/reports", icon: BarChart3 },
    ],
  },
  {
    group: "content",
    items: [
      { key: "gallery", href: "/admin/gallery", icon: Images },
      { key: "settings", href: "/admin/settings", icon: Settings },
    ],
  },
];

export const ALL_NAV = NAV.flatMap((g) => g.items);

/** Active item for a pathname (exact for the dashboard, prefix for sections). */
export function activeNav(pathname: string) {
  return ALL_NAV.find((i) => (i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href)));
}
