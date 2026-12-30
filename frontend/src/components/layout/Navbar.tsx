"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, Phone, Search, Ticket } from "lucide-react";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";
import { useLanguageStore, useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";

function PublicLinks() {
  const { t } = useTranslation();
  return <>
    <Link href="/#routes">{t.nav.routes}</Link>
    <Link href="/#vehicles">{t.nav.vehicles}</Link>
    <Link href="/my-tickets">{t.nav.myTicket}</Link>
  </>;
}

function Disclosure({ label, children, mobile = false }: {
  label: string;
  children: React.ReactNode;
  mobile?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div className="public-disclosure" ref={root}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <button type="button" ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)}>
        {mobile && <Menu aria-hidden />}{label}{!mobile && <ChevronDown aria-hidden size={16} />}
      </button>
      {open && <div className="public-menu" onClick={e => {
        if ((e.target as Element).closest("a,button:not([aria-expanded])")) setOpen(false);
      }}>{children}</div>}
    </div>
  );
}

export function Account() {
  const { t } = useTranslation();
  const user = useAuthStore(s => s.user);
  const logout = useAuthStore(s => s.logout);
  const router = useRouter();
  if (!user) return <Link href="/login">{t.nav.login}</Link>;
  return (
    <Disclosure label={t.nav.account}>
      {user.role === "ADMIN" && <Link href="/admin">{t.auth.admin}</Link>}
      <button onClick={() => { logout(); router.push("/"); }}>{t.auth.logout}</button>
    </Disclosure>
  );
}

export function LanguageButton() {
  const { t, language } = useTranslation();
  const toggle = useLanguageStore(s => s.toggleLanguage);
  const ne = language === "ne";
  return (
    <button className="public-language" onClick={toggle} aria-label={t.nav.switchLanguage}>
      <span lang={ne ? "en" : "ne"}>{ne ? "English" : "नेपाली"}</span>
    </button>
  );
}

export function Navbar() {
  const { t, language } = useTranslation();
  return (
    <header className="public-header">
      <div className="public-inner">
        <Link className="public-brand" href="/">
          <Image src="/apple-touch-icon.png" alt="" width={52} height={52} priority />
          <span><strong>{t.brand.name}</strong><small>{t.brand.tagline}</small></span>
        </Link>
        <nav aria-label={t.nav.label}>
          <PublicLinks />
          <Link href="/#contact">{t.nav.help}</Link>
          <Account />
        </nav>
        <LanguageButton />
        <a className="public-phone" href={CONTACT.phoneHref}>
          <Phone aria-hidden size={18} />{localizeDigits(formatPhone(CONTACT.phone), language)}
        </a>
      </div>
    </header>
  );
}

export function BottomBar() {
  const { t } = useTranslation();
  const path = usePathname();
  const user = useAuthStore(s => s.user);
  return (
    <nav className="public-dock" aria-label={t.nav.label}>
      <Link href="/#search" aria-current={["/", "/search", "/book"].includes(path) ? "page" : undefined}>
        <Search aria-hidden />{t.nav.search}
      </Link>
      <Link href="/my-tickets" aria-current={path === "/my-tickets" ? "page" : undefined}>
        <Ticket aria-hidden />{t.nav.myTicket}
      </Link>
      <a href={CONTACT.phoneHref}><Phone aria-hidden />{t.nav.call}</a>
      <Disclosure label={t.nav.more} mobile>
        <Link href="/#routes">{t.nav.routes}</Link>
        <Link href="/#vehicles">{t.nav.vehicles}</Link>
        <Link href="/#contact">{t.nav.help}</Link>
        {user ? <Account /> : <Link href="/login">{t.nav.login}</Link>}
      </Disclosure>
    </nav>
  );
}
