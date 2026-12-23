"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { House, Menu, Phone, Search, Ticket, Headphones, X, LogIn } from "lucide-react";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";
import { useLanguageStore, useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";

export function Call({label, className}: {label?:string; className?:string}) {
  const { language } = useTranslation();
  return <a href={CONTACT.phoneHref} className={className}><Phone aria-hidden />{label || localizeDigits(formatPhone(CONTACT.phone),language)}</a>;
}

export function TravelShell({children}: {children:React.ReactNode}) {
  const {t,language} = useTranslation();
  const ne = language === "ne";
  const toggle = useLanguageStore(s=>s.toggleLanguage);
  const user = useAuthStore(s=>s.user);
  const logout = useAuthStore(s=>s.logout);
  const [open,setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const links = <>
    <Link href="/#routes">{t.nav.routes}</Link><Link href="/#vehicles">{t.nav.vehicles}</Link>
    <Link href="/my-tickets"><Ticket aria-hidden />{t.nav.myTicket}</Link><Link href="/#contact">{t.nav.contact}</Link>
  </>;
  const account = user ? <>
    {user.role==="ADMIN" && <Link href="/admin">{t.auth.admin}</Link>}
    <button onClick={logout}>{t.auth.logout}</button>
  </> : <Link className="travel-button" href="/login"><LogIn aria-hidden />{t.nav.login}</Link>;
  return <div className="traveller">
    <header className="travel-header" onKeyDown={e=>{if(e.key==="Escape"){setOpen(false);trigger.current?.focus()}}}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
      <div className="travel-width travel-split">
        <Link href="/" className="travel-brand" aria-label={t.brand.name}>
          <Image src="/apple-touch-icon.png" width={54} height={54} alt="" priority />
          <div><strong>{t.brand.name}</strong>{t.brand.tagline}</div>
        </Link>
        <nav className="travel-wide" aria-label={t.nav.label}>{links}</nav>
        <Call />
        <button onClick={toggle} aria-label={t.nav.switchLanguage}>{ne?"English":"नेपाली"}</button>
        <div className="travel-wide">{account}</div>
        <button ref={trigger} className="travel-small" aria-label={open?t.nav.closeMenu:t.nav.openMenu}
          aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
      </div>
      {open && <nav className="travel-menu travel-small" onClick={()=>setOpen(false)}>{links}{account}</nav>}
    </header>
    <main>{children}</main>
    <footer className="travel-footer">
      <div className="travel-width">
        <h3>{t.brand.name}</h3><p>{t.footer.committee}</p>
        <nav className="travel-row">{links}<Call/></nav>
        <div>{ne?"तस्बिर":"Photo"} · <a href="https://commons.wikimedia.org/wiki/File:Salyan_District_views.jpg">Tabindra, Salyan District views</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a> ({ne?"काटिएको, WebP":"cropped, WebP"})</div>
      </div>
    </footer>
    <nav className="travel-dock" aria-label={t.nav.label}>
      <Link href="/#top" aria-current="page"><House/>{t.nav.home}</Link>
      <Link href="/#search"><Search/>{ne?"खोज्नुहोस्":"Search"}</Link>
      <Link href="/my-tickets"><Ticket/>{t.nav.myTicket}</Link>
      <Link href="/#contact"><Headphones/>{ne?"सहयोग":"Help"}</Link>
    </nav>
  </div>;
}
