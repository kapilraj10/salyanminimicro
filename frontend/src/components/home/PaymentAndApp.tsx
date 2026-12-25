"use client";

import { useTranslation } from "@/store/language-store";
import { PAYMENT_METHODS } from "@/lib/constants";

export function PaymentAndApp() {
  const { t } = useTranslation();

  return (
    <section className="mx-auto flex max-w-[1200px] flex-wrap gap-[18px] px-4 pb-14 sm:px-6">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4 rounded-2xl border border-line bg-white p-[26px]">
        <h2 className="m-0 text-2xl font-extrabold text-heading">{t.payment.title}</h2>
        <div className="grid grid-cols-2 gap-3">
          {PAYMENT_METHODS.map((m) => (
            <div key={m} className="flex h-16 items-center justify-center rounded-xl border border-line text-lg font-bold text-body">
              {m === "Cash" ? t.checkout.cash : m}
            </div>
          ))}
        </div>
        <p className="m-0 text-base text-subtle">{t.payment.note}</p>
      </div>

      <div className="flex min-w-0 flex-[1_1_420px] flex-col justify-center gap-3.5 rounded-2xl bg-primary p-[26px] text-white">
        <span className="self-start rounded-full bg-white/15 px-2.5 py-0.5 text-base font-bold">{t.app.badge}</span>
        <h2 className="m-0 text-[26px] font-extrabold">{t.app.title}</h2>
        <p className="m-0 text-base leading-relaxed text-on-primary">{t.app.text}</p>
        <div className="flex flex-wrap gap-2.5">
          <a href="#playstore" className="flex h-12 items-center rounded-[10px] bg-white px-[18px] text-base font-bold text-heading no-underline hover:text-heading">
            Google Play
          </a>
          <a href="#appstore" className="flex h-12 items-center rounded-[10px] border border-white/60 px-[18px] text-base font-bold text-white no-underline hover:text-white">
            App Store
          </a>
        </div>
      </div>
    </section>
  );
}
