"use client";

import Link from "next/link";
import { useTranslation } from "@/store/language-store";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";

export function Footer() {
  const { t, language } = useTranslation();
  const linkClass = "text-footer-text no-underline hover:text-white";

  return (
    <footer id="about" className="bg-heading text-footer-text">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-7 px-4 pt-12 pb-6 sm:px-6">
        <div className="flex flex-col gap-2.5">
          <span className="text-xl font-extrabold text-white">{t.brand.name}</span>
          <p className="m-0 text-[15px] leading-relaxed">
            {t.footer.committee}
            <br />
            {t.footer.regNo}
          </p>
        </div>

        <div className="flex flex-col gap-2 text-[15px]">
          <span className="text-base font-bold text-white">{t.footer.links}</span>
          <Link href="/#routes" className={linkClass}>{t.nav.routes}</Link>
          <Link href="/#vehicles" className={linkClass}>{t.nav.vehicles}</Link>
          <Link href="/#gallery" className={linkClass}>{t.nav.gallery}</Link>
          <Link href="/my-tickets" className={linkClass}>{t.nav.myTicket}</Link>
          <Link href="/#about" className={linkClass}>{t.nav.about}</Link>
        </div>

        <div className="flex flex-col gap-2 text-[15px]">
          <span className="text-base font-bold text-white">{t.footer.policy}</span>
          <a href="#cancel" className={linkClass}>{t.footer.cancelPolicy}</a>
          <a href="#terms" className={linkClass}>{t.footer.terms}</a>
          <a href="#privacy" className={linkClass}>{t.footer.privacy}</a>
        </div>

        <div className="flex flex-col gap-2 text-[15px]">
          <span className="text-base font-bold text-white">{t.footer.counters}</span>
          <span>{t.footer.mainCounter}</span>
          <span>{t.footer.branchCounter}</span>
          <span>
            {t.footer.phone}:{" "}
            <a href={CONTACT.phoneHref} className="font-semibold text-white no-underline hover:text-footer-text">
              {localizeDigits(formatPhone(CONTACT.phone), language)}
            </a>
          </span>
          <span>{t.footer.email}</span>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-2 border-t border-footer-line px-4 pt-4 pb-7 text-sm sm:px-6">
        <span>{t.footer.copyright(t.footer.year)}</span>
        <span>{CONTACT.website}</span>
      </div>
    </footer>
  );
}
