"use client";

import { Armchair, Clock, CreditCard, QrCode } from "lucide-react";
import { useTranslation } from "@/store/language-store";

const ICONS = [Armchair, CreditCard, QrCode, Clock];

export function WhyUs() {
  const { t } = useTranslation();

  return (
    <section className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-14 sm:px-6">
      <h2 className="m-0 text-[28px] font-extrabold text-heading sm:text-[32px]">{t.why.title}</h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-[18px]">
        {t.why.items.map((item, i) => {
          const Icon = ICONS[i];
          return (
            <div key={i} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-[22px]">
              <div className="flex size-12 items-center justify-center rounded-xl bg-tint">
                <Icon className="size-6 text-primary" aria-hidden="true" />
              </div>
              <h3 className="m-0 text-xl font-bold">{item.title}</h3>
              <p className="m-0 text-base leading-relaxed text-subtle">{item.text}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
