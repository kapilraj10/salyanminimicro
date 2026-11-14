"use client";

import { useTranslation } from "@/store/language-store";
import { localizeDigits } from "@/lib/format";

export function HowToBook() {
  const { t, language } = useTranslation();

  return (
    <section className="border-y border-line bg-white">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-4 py-14 sm:px-6">
        <h2 className="m-0 text-center text-[28px] font-extrabold text-heading sm:text-[32px]">{t.steps.title}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-6">
          {t.steps.items.map((s, i) => (
            <div key={i} className="flex flex-col items-center gap-2.5 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-primary text-2xl font-extrabold text-white">
                {localizeDigits(i + 1, language)}
              </div>
              <h3 className="m-0 text-xl font-bold">{s.title}</h3>
              <p className="m-0 max-w-[240px] text-base leading-normal text-subtle">{s.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
