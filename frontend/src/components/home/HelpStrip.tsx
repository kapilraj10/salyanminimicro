"use client";

import { Phone } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";

export function HelpStrip() {
  const { t, language } = useTranslation();

  return (
    <section id="contact" className="mx-auto max-w-[1200px] scroll-mt-32 px-4 pb-14 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-help-line bg-help px-[26px] py-[22px]">
        <div>
          <h2 className="m-0 text-[22px] font-extrabold text-heading">{t.help.title}</h2>
          <p className="mt-1 mb-0 text-base text-subtle">{t.help.text}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={CONTACT.phoneHref}
            className="flex h-12 items-center gap-2 rounded-[10px] bg-cta px-5 text-base font-bold text-white no-underline hover:bg-cta-dark hover:text-white"
          >
            <Phone className="size-[18px]" aria-hidden="true" />
            {localizeDigits(formatPhone(CONTACT.phone), language)}
          </a>
          <a
            href="#faq"
            className="flex h-12 items-center rounded-[10px] border border-field bg-white px-5 text-base font-bold text-body no-underline hover:text-body"
          >
            {t.help.faq}
          </a>
        </div>
      </div>
    </section>
  );
}
