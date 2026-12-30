"use client";

import Link from "next/link";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";
import { PublicLinks } from "./Navbar";

export function Footer() {
  const { t, language } = useTranslation();
  const user = useAuthStore(s => s.user);
  return (
    <footer id="about" className="public-footer">
      <div className="public-inner">
        <div><strong>{t.brand.name}</strong>{t.footer.committee}</div>
        <nav aria-label={t.nav.footer}>
          <PublicLinks />
          {!user && <Link href="/login">{t.nav.login}</Link>}
          <a href={CONTACT.phoneHref}>{localizeDigits(formatPhone(CONTACT.phone), language)}</a>
        </nav>
      </div>
    </footer>
  );
}
