"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bus,
  ChevronDown,
  Clock,
  Languages,
  LogOut,
  Menu,
  Phone,
  ShieldCheck,
  Ticket,
  X,
} from "lucide-react";
import { useLanguageStore, useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { t, language } = useTranslation();
  const toggleLanguage = useLanguageStore((s) => s.toggleLanguage);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const router = useRouter();
  const pathname = usePathname();

  const [open, setOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Subtle shadow once the page scrolls under the sticky header.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the user menu on outside click or Escape.
  useEffect(() => {
    if (!userMenu) return;
    const onClick = (e: MouseEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setUserMenu(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setUserMenu(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [userMenu]);

  const onLogout = () => {
    logout();
    setOpen(false);
    setUserMenu(false);
    router.push("/");
  };

  const links = [
    { href: "/#top", label: t.nav.home },
    { href: "/#routes", label: t.nav.routes },
    { href: "/#vehicles", label: t.nav.vehicles },
    { href: "/#gallery", label: t.nav.gallery },
    { href: "/#about", label: t.nav.about },
    { href: "/#contact", label: t.nav.contact },
  ];

  const firstName = user?.name.split(" ")[0] ?? "";
  const initial = firstName.charAt(0).toUpperCase();

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur transition-shadow",
        scrolled && "shadow-[0_6px_20px_rgba(10,40,50,0.08)]",
      )}
    >
      {/* Top contact bar */}
      <div className="bg-primary-dark text-sm text-on-primary">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <span className="hidden items-center gap-1.5 sm:flex">
            <Clock className="size-4" aria-hidden="true" />
            {t.nav.topNote}
          </span>
          <a
            href={CONTACT.phoneHref}
            className="ml-auto flex items-center gap-1.5 font-semibold text-white no-underline hover:text-on-primary"
          >
            <Phone className="size-4" aria-hidden="true" />
            {localizeDigits(formatPhone(CONTACT.phone), language)}
          </a>
        </div>
      </div>

      <nav
        aria-label={t.nav.label}
        className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6"
      >
        <Link href="/" className="group flex items-center gap-2.5 text-primary no-underline">
          <span className="flex size-11 items-center justify-center rounded-[10px] bg-primary transition-transform group-hover:-rotate-3">
            <Bus className="size-6 text-white" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-xl font-extrabold">{t.brand.name}</span>
            <span className="text-[13px] text-subtle">{t.brand.tagline}</span>
          </span>
        </Link>

        <div className="hidden items-center gap-x-6 text-base font-medium lg:flex">
          {links.map((l, i) => {
            const active = i === 0 && pathname === "/";
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "relative py-1 no-underline after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-cta after:transition-transform hover:text-primary hover:after:scale-x-100",
                  active ? "font-bold text-primary after:scale-x-100" : "text-body",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.nav.switchLanguage}
            className="flex h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-field bg-white px-3.5 text-[15px] font-semibold text-body hover:bg-surface"
          >
            <Languages className="size-4" aria-hidden="true" />
            {language === "en" ? "नेपाली" : "English"}
          </button>
          <Link
            href="/my-tickets"
            className={cn(
              "hidden h-11 items-center gap-1.5 rounded-[10px] border border-primary px-4 text-[15px] font-semibold text-primary no-underline hover:bg-tint sm:flex",
              pathname === "/my-tickets" && "bg-tint",
            )}
          >
            <Ticket className="size-4" aria-hidden="true" />
            {t.nav.myTicket}
          </Link>

          {user ? (
            <div ref={userMenuRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setUserMenu((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={userMenu}
                className="flex h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-primary pr-3 pl-1.5 text-[15px] font-bold text-white hover:bg-primary-dark"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-white/20 text-sm" aria-hidden="true">
                  {initial}
                </span>
                <span className="max-w-[110px] truncate">{firstName}</span>
                <ChevronDown className={cn("size-4 transition-transform", userMenu && "rotate-180")} aria-hidden="true" />
              </button>
              {userMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1.5 shadow-[0_12px_32px_rgba(10,40,50,0.14)]"
                >
                  <div className="border-b border-line-soft px-4 pt-1.5 pb-2.5">
                    <p className="m-0 truncate font-bold text-heading">{user.name}</p>
                    <p className="m-0 text-sm text-subtle">{user.phone}</p>
                  </div>
                  {user.role === "ADMIN" && (
                    <MenuLink href="/admin" icon={ShieldCheck} onClick={() => setUserMenu(false)}>
                      {t.auth.admin}
                    </MenuLink>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={onLogout}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-[15px] font-semibold text-cta hover:bg-surface"
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    {t.auth.logout}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden h-11 items-center rounded-[10px] bg-primary px-[18px] text-[15px] font-bold text-white no-underline hover:bg-primary-dark hover:text-white sm:flex"
            >
              {t.nav.login}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={open}
            className="flex size-11 cursor-pointer items-center justify-center rounded-[10px] border border-field bg-white text-body lg:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="border-t border-line bg-white lg:hidden">
          <div className="mx-auto flex max-w-[1200px] flex-col px-4 py-2 sm:px-6">
            {user && (
              <div className="flex items-center gap-3 border-b border-line-soft py-3 sm:hidden">
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary font-bold text-white" aria-hidden="true">
                  {initial}
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="font-bold text-heading">{user.name}</span>
                  <span className="text-sm text-subtle">{user.phone}</span>
                </span>
              </div>
            )}
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-3 text-base font-medium text-body no-underline hover:bg-surface"
              >
                {l.label}
              </Link>
            ))}
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2 py-3 text-base font-semibold text-primary no-underline hover:bg-surface"
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
                {t.auth.admin}
              </Link>
            )}
            <div className="flex gap-2.5 py-3 sm:hidden">
              <Link
                href="/my-tickets"
                onClick={() => setOpen(false)}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-primary font-semibold text-primary no-underline"
              >
                <Ticket className="size-4" aria-hidden="true" />
                {t.nav.myTicket}
              </Link>
              {user ? (
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-primary font-bold text-white"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {t.auth.logout}
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-primary font-bold text-white no-underline hover:text-white"
                >
                  {t.nav.login}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function MenuLink({
  href,
  icon: Icon,
  onClick,
  children,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="flex items-center gap-2.5 px-4 py-2.5 text-[15px] font-semibold text-body no-underline hover:bg-surface hover:text-primary"
    >
      <Icon className="size-4" aria-hidden="true" />
      {children}
    </Link>
  );
}
