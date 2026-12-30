"use client";

import { Navbar, BottomBar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Phone } from "lucide-react";
import { CONTACT } from "@/lib/constants";
import { formatPhone, localizeDigits } from "@/lib/format";
import { useTranslation } from "@/store/language-store";

export function Call({label, className}: {label?:string; className?:string}) {
  const { language } = useTranslation();
  return <a href={CONTACT.phoneHref} className={className}><Phone aria-hidden />{label || localizeDigits(formatPhone(CONTACT.phone),language)}</a>;
}

export function TravelShell({children}: {children:React.ReactNode}) {
  return (
    <div className="public-shell">
      <Navbar />
      <main className="traveller">{children}</main>
      <Footer photoCredit />
      <BottomBar />
    </div>
  );
}
