"use client";

import Image from "next/image";
import Link from "next/link";
import { Phone } from "lucide-react";
import { useToday } from "@/components/shared/TravelDays";
import { useTranslation } from "@/store/language-store";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";
import { Account, LanguageButton } from "./Navbar";

export function Footer() {
  const { t, language } = useTranslation();
  const year = useToday()?.slice(0, 4);

  return (
    <footer id="about" className="public-footer" aria-label={t.nav.footer}>
      <div className="footer-road" aria-hidden="true" />
      <div className="public-inner">
        <div className="footer-brand">
          <Image src="/apple-touch-icon.png" alt="" width={56} height={56} />
          <div>
            <strong>{t.brand.name}</strong>
            {t.footer.committee}
          </div>
        </div>
        <nav aria-label={t.footer.travel}>
          <h2>{t.footer.travel}</h2>
          <Link href="/#search">{t.search.label}</Link>
          <Link href="/#routes">{t.nav.routes}</Link>
          <Link href="/#vehicles">{t.nav.vehicles}</Link>
        </nav>
        <nav aria-label={t.nav.help}>
          <h2>{t.nav.help}</h2>
          <Link href="/my-tickets">{t.nav.myTicket}</Link>
          <Link href="/#faq" aria-label={t.help.faq}>
            {language === "en" ? "FAQ" : t.help.faq}
          </Link>
          <Account />
        </nav>
        <div className="footer-contact">
          <h2>{t.nav.contact}</h2>
          <p>{t.footer.callCounter}</p>
          <a className="footer-phone" href={CONTACT.phoneHref}>
            <Phone size={22} aria-hidden />
            {localizeDigits(formatPhone(CONTACT.phone), language)}
          </a>
        </div>
        <div className="footer-bottom">
          <div>© {year && localizeDigits(year, language)} {t.brand.name}</div>
          <LanguageButton />
        </div>
      </div>
    </footer>
  );
}
