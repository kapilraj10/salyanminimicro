"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bus, ChevronsLeft, ChevronsRight, ExternalLink, LogOut } from "lucide-react";
import { useAdminT } from "@/lib/admin/i18n";
import { useAuthStore } from "@/store/auth-store";
import { useAdminUi } from "@/store/admin-ui-store";
import { cn } from "@/lib/utils";
import { NAV, activeNav } from "./nav";

export function SidebarContent({ collapsed, onNavigate, onLogout }: { collapsed: boolean; onNavigate?: () => void; onLogout: () => void }) {
  const { t } = useAdminT();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const toggleCollapsed = useAdminUi((s) => s.toggleCollapsed);
  const active = activeNav(pathname);

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className={cn("flex h-16 shrink-0 items-center gap-2.5 border-b border-white/10", collapsed ? "justify-center px-2" : "px-5")}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/12 ring-1 ring-white/15">
          <Bus className="size-5 text-white" aria-hidden="true" />
        </span>
        {!collapsed && (
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[15px] font-bold text-white">{t.brand.name}</span>
            <span className="truncate text-xs text-white/60">{t.brand.sub}</span>
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label={t.brand.panel} className="flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((g) => (
          <div key={g.group} className="mb-4 last:mb-0">
            {!collapsed ? (
              <p className="mx-2 mb-1.5 text-[11px] font-semibold tracking-wider text-white/45 uppercase">{t.nav.groups[g.group]}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden="true" />
            )}
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {g.items.map((item) => {
                const isActive = active?.key === item.key;
                const label = t.nav[item.key];
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      title={collapsed ? label : undefined}
                      className={cn(
                        "group relative flex h-9 items-center gap-3 rounded-lg text-[13.5px] font-medium no-underline transition-colors",
                        collapsed ? "justify-center px-0" : "px-2.5",
                        isActive ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/6 hover:text-white",
                      )}
                    >
                      {isActive && <span className="absolute top-1.5 bottom-1.5 -left-3 w-1 rounded-r-full bg-[#7fd1df]" aria-hidden="true" />}
                      <item.icon className={cn("size-[18px] shrink-0", isActive ? "text-white" : "text-white/60 group-hover:text-white")} />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer: site link, collapse, profile */}
      <div className="shrink-0 border-t border-white/10 p-3">
        <div className={cn("mb-2 flex gap-1", collapsed && "flex-col")}>
          <Link
            href="/"
            target="_blank"
            title={t.nav.viewSite}
            className={cn(
              "flex h-8 flex-1 items-center gap-2 rounded-lg px-2.5 text-[13px] text-white/65 no-underline hover:bg-white/6 hover:text-white",
              collapsed && "justify-center px-0",
            )}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            {!collapsed && t.nav.viewSite}
          </Link>
          {!onNavigate && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? t.nav.expand : t.nav.collapse}
              title={collapsed ? t.nav.expand : t.nav.collapse}
              className="hidden h-8 w-8 cursor-pointer items-center justify-center self-center rounded-lg text-white/65 hover:bg-white/6 hover:text-white lg:flex"
            >
              {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            </button>
          )}
        </div>
        {user && (
          <div className={cn("flex items-center gap-2.5 rounded-lg bg-white/6 p-2", collapsed && "flex-col p-1.5")}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#7fd1df] text-sm font-bold text-brand-dark" aria-hidden="true">
              {user.name.charAt(0).toUpperCase()}
            </span>
            {!collapsed && (
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-[13px] font-semibold text-white">{user.name}</span>
                <span className="truncate text-xs text-white/55">{user.phone}</span>
              </span>
            )}
            <button
              type="button"
              onClick={onLogout}
              aria-label="Logout"
              title="Logout"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-white/65 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
