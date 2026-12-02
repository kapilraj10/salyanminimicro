"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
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
        "sticky top-0 z-40 border-b border-white/15 bg-primary backdrop-blur transition-shadow",
        scrolled && "shadow-[0_6px_20px_rgba(18,37,74,0.22)]",
      )}
    >
      {/* Top contact bar */}
      <div className="bg-primary-dark text-base text-on-primary">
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
        <Link href="/" className="group flex items-center gap-2.5 text-white no-underline">
          <Image
            src="/salyan_logo_HD_transparent.png"
            alt="Salyan Mini Micro Logo"
            width={60}
            height={60}
            priority
            className="size-12 shrink-0 rounded-full bg-white object-contain sm:size-14"
          />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="whitespace-nowrap text-base font-extrabold text-white sm:text-xl">{t.brand.name}</span>
            <span className="hidden text-base text-white/80 sm:block">{t.brand.tagline}</span>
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
                  "relative py-1 no-underline after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-white after:transition-transform hover:text-white hover:after:scale-x-100",
                  active ? "font-bold text-white after:scale-x-100" : "text-white/85",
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
            className="flex h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-field bg-white px-3.5 text-base font-semibold text-body hover:bg-surface"
          >
            <Languages className="size-4" aria-hidden="true" />
            {language === "en" ? "नेपाली" : "English"}
          </button>
          <Link
            href="/my-tickets"
            className={cn(
              "hidden h-11 items-center gap-1.5 rounded-[10px] border border-white/60 px-4 text-base font-semibold text-white no-underline hover:bg-white/10",
              pathname === "/my-tickets" && "bg-white/15",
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
                className="flex h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-white pr-3 pl-1.5 text-base font-bold text-primary hover:bg-surface"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-base" aria-hidden="true">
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
                    className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-base font-semibold text-destructive hover:bg-surface"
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
              className="hidden h-11 items-center rounded-[10px] bg-white px-[18px] text-base font-bold text-primary no-underline hover:bg-surface sm:flex"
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
        <div className="border-t border-white/15 bg-primary lg:hidden">
          <div className="mx-auto flex max-w-[1200px] flex-col px-4 py-2 sm:px-6">
            {user && (
              <div className="flex items-center gap-3 border-b border-white/15 py-3 sm:hidden">
                <span className="flex size-10 items-center justify-center rounded-lg bg-white/15 font-bold text-white" aria-hidden="true">
                  {initial}
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="font-bold text-white">{user.name}</span>
                  <span className="text-base text-white/80">{user.phone}</span>
                </span>
              </div>
            )}
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-3 text-base font-medium text-white/90 no-underline hover:bg-white/10 hover:text-white"
              >
                {l.label}
              </Link>
            ))}
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2 py-3 text-base font-semibold text-white no-underline hover:bg-white/10"
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
                {t.auth.admin}
              </Link>
            )}
            <div className="flex gap-2.5 py-3 sm:hidden">
              <Link
                href="/my-tickets"
                onClick={() => setOpen(false)}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-white/60 font-semibold text-white no-underline"
              >
                <Ticket className="size-4" aria-hidden="true" />
                {t.nav.myTicket}
              </Link>
              {user ? (
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-primary-dark font-bold text-white"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {t.auth.logout}
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-white font-bold text-primary no-underline hover:bg-surface hover:text-primary"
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
      className="flex items-center gap-2.5 px-4 py-2.5 text-base font-semibold text-body no-underline hover:bg-surface hover:text-primary"
    >
      <Icon className="size-4" aria-hidden="true" />
      {children}
    </Link>
  );
}
