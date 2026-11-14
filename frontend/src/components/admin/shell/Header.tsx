"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, ExternalLink, Languages, LogOut, Menu, Search, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminT } from "@/lib/admin/i18n";
import { useAuthStore } from "@/store/auth-store";
import { useLanguageStore } from "@/store/language-store";
import { activeNav } from "./nav";
import { Notifications } from "./Notifications";

export function Header({ onMenu, onLogout }: { onMenu: () => void; onLogout: () => void }) {
  const { t, language } = useAdminT();
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const toggleLanguage = useLanguageStore((s) => s.toggleLanguage);
  const [q, setQ] = useState("");
  const current = activeNav(pathname);
  const title = current ? t.nav[current.key] : t.brand.panel;
  const today = new Intl.DateTimeFormat(language === "ne" ? "ne-NP" : "en-GB", {
    timeZone: "Asia/Kathmandu",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (term) router.push(`/admin/bookings?q=${encodeURIComponent(term)}`);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-stroke bg-white/90 px-4 backdrop-blur sm:px-6 print:hidden">
      <button
        type="button"
        onClick={onMenu}
        aria-label={t.nav.openMenu}
        className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-ink-2 hover:bg-canvas lg:hidden"
      >
        <Menu className="size-5" />
      </button>

      <div className="min-w-0 flex-1 lg:flex-none">
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-ink-3 sm:flex">
          <Link href="/admin" className="text-ink-3 no-underline hover:text-ink-1">
            {t.header.home}
          </Link>
          {current && current.href !== "/admin" && (
            <>
              <ChevronRight className="size-3" aria-hidden="true" />
              <span className="text-ink-2">{title}</span>
            </>
          )}
        </nav>
        <p className="m-0 truncate text-[15px] font-semibold text-ink-1">{title}</p>
      </div>

      <form onSubmit={search} role="search" className="relative mx-auto hidden w-full max-w-md md:block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.header.search}
          aria-label={t.header.search}
          className="h-9 w-full rounded-lg border border-stroke bg-canvas pr-3 pl-9 text-sm text-ink-1 outline-none placeholder:text-ink-3 focus:border-brand focus:bg-white focus:ring-3 focus:ring-brand/15"
        />
      </form>

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <span className="hidden text-[13px] whitespace-nowrap text-ink-3 xl:inline">{today}</span>
        <span className="mx-1 hidden h-5 w-px bg-stroke xl:block" aria-hidden="true" />
        <button
          type="button"
          onClick={toggleLanguage}
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-ink-2 hover:bg-canvas hover:text-ink-1"
        >
          <Languages className="size-4" aria-hidden="true" />
          {language === "en" ? "नेपाली" : "English"}
        </button>
        <Notifications />
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex h-9 cursor-pointer items-center gap-2 rounded-lg pr-1.5 pl-1 hover:bg-canvas">
              <span className="flex size-7 items-center justify-center rounded-md bg-brand text-xs font-bold text-white" aria-hidden="true">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-28 truncate text-[13px] font-semibold text-ink-1 sm:inline">{user.name}</span>
              <ChevronDown className="size-3.5 text-ink-3" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2 py-1.5">
                <p className="m-0 truncate text-sm font-semibold text-ink-1">{user.name}</p>
                <p className="m-0 truncate text-xs text-ink-3">
                  {user.phone} · {user.role}
                </p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem render={<Link href="/admin/settings" />} className="gap-2 no-underline">
                <Settings className="size-4" /> {t.nav.settings}
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/" target="_blank" />} className="gap-2 no-underline">
                <ExternalLink className="size-4" /> {t.nav.viewSite}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onLogout} className="gap-2 text-red-600">
                <LogOut className="size-4" /> {t.header.logout}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
